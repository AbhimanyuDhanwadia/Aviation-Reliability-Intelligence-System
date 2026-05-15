import os
import sys
import json
import re
from pathlib import Path
from typing import Any

# Add project root to sys.path for imports
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.append(str(PROJECT_ROOT))
sys.path.append(str(PROJECT_ROOT / "backend"))

import uvicorn
from fastapi import FastAPI
from sqlalchemy import create_engine, inspect, text
from dotenv import load_dotenv

# Load environment variables
load_dotenv(PROJECT_ROOT / ".env")

# ── API Documentation Extraction ─────────────────────────────────────────────

def get_api_docs():
    from backend.main import app
    
    api_docs = []
    for route in app.routes:
        if hasattr(route, "path") and hasattr(route, "methods"):
            # Skip internal FastAPI routes
            if route.path.startswith("/openapi") or route.path.startswith("/docs") or route.path.startswith("/redoc"):
                continue
                
            methods = ", ".join(route.methods)
            path = route.path
            
            # Try to get request/response info
            request_payload = "N/A"
            response_schema = "JSON" # Default
            
            # Simple heuristic for payload
            if "POST" in methods or "PUT" in methods:
                request_payload = "Check Pydantic Model"
            
            # Check for path parameters
            path_params = re.findall(r"\{(.*?)\}", path)
            if path_params:
                request_payload = f"Path params: {', '.join(path_params)}"

            api_docs.append({
                "Endpoint": f"`{path}`",
                "Method": methods,
                "Request Payload": request_payload,
                "Response Schema": response_schema
            })
            
    return api_docs

# ── Database Schema Extraction ────────────────────────────────────────────────

def get_db_schema():
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        # Fallback to parsing schema.sql if no DB URL
        return get_schema_from_file()

    try:
        engine = create_engine(database_url)
        inspector = inspect(engine)
        schemas = ["bronze", "silver", "telemetry", "gold"]
        db_data = []

        for schema in schemas:
            tables = inspector.get_table_names(schema=schema)
            for table in tables:
                columns = inspector.get_columns(table, schema=schema)
                pk = inspector.get_pk_constraint(table, schema=schema)
                fks = inspector.get_foreign_keys(table, schema=schema)
                
                table_name = f"{schema}.{table}"
                for col in columns:
                    is_pk = col['name'] in pk['constrained_columns']
                    fk_info = ""
                    for fk in fks:
                        if col['name'] in fk['constrained_columns']:
                            idx = fk['constrained_columns'].index(col['name'])
                            fk_info = f"FK -> {fk['referred_schema']}.{fk['referred_table']}({fk['referred_columns'][idx]})"
                    
                    db_data.append({
                        "Table": table_name,
                        "Column Name": col['name'],
                        "Data Type": str(col['type']),
                        "Constraint": "PK" if is_pk else (fk_info if fk_info else "-")
                    })
        return db_data
    except Exception as e:
        print(f"Error connecting to DB: {e}")
        return get_schema_from_file()

def get_schema_from_file():
    schema_path = PROJECT_ROOT / "schema.sql"
    if not schema_path.exists():
        return []
    
    with open(schema_path, "r") as f:
        content = f.read()
    
    db_data = []
    # Match CREATE TABLE IF NOT EXISTS schema.table ( ... );
    table_blocks = re.findall(r"CREATE TABLE IF NOT EXISTS\s+([\w\.]+)\s*\((.*?)\);", content, re.DOTALL)
    
    for table_name, body in table_blocks:
        lines = [line.strip() for line in body.split("\n") if line.strip() and not line.strip().startswith("--")]
        for line in lines:
            line_upper = line.upper()
            if "PRIMARY KEY" in line_upper and "(" in line: continue
            if "FOREIGN KEY" in line_upper: continue
            if "CHECK" in line_upper: continue
            if line.startswith(")") or line.startswith("("): continue
            if "UNIQUE" in line_upper and "(" in line: continue
            if "'" in line or "IN (" in line_upper: continue # Skip constraint values
            
            # Simple column parsing: name type [constraints]
            parts = line.replace(",", "").split()
            if not parts: continue
            
            col_name = parts[0]
            if col_name.upper() in ["CONSTRAINT", "PRIMARY", "UNIQUE", "CHECK", "FOREIGN"]:
                continue
                
            col_type = parts[1] if len(parts) > 1 else "Unknown"
            
            constraint = "-"
            if "PRIMARY KEY" in line_upper: constraint = "PK"
            elif "REFERENCES" in line_upper:
                ref_match = re.search(r"REFERENCES\s+([\w\.\(\)]+)", line, re.IGNORECASE)
                if ref_match: constraint = f"FK -> {ref_match.group(1)}"

            db_data.append({
                "Table": table_name,
                "Column Name": col_name,
                "Data Type": col_type,
                "Constraint": constraint
            })
    return db_data

# ── Frontend Architecture Extraction ──────────────────────────────────────────

def get_file_tree(startpath):
    tree = []
    for root, dirs, files in os.walk(startpath):
        # Skip node_modules and .git
        if "node_modules" in root or ".git" in root or "__pycache__" in root:
            continue
        level = root.replace(str(startpath), "").count(os.sep)
        indent = "  " * level
        tree.append(f"{indent}- {os.path.basename(root)}/")
        sub_indent = "  " * (level + 1)
        for f in files:
            tree.append(f"{sub_indent}- {f}")
    return "\n".join(tree)

def extract_component_info(file_path):
    if not os.path.exists(file_path):
        return {"props": "N/A", "state": "N/A"}
        
    with open(file_path, "r") as f:
        content = f.read()
    
    # Extract props
    # Case 1: const Comp = ({ a, b }) =>
    # Case 2: function Comp({ a, b })
    props_match = re.search(r"(?:const|function)\s+\w+\s*(?:=\s*)?\(\{?\s*([^)]*?)\s*\}?\)", content, re.DOTALL)
    props = "N/A"
    if props_match:
        props_text = props_match.group(1).strip()
        # Clean up comments and newlines
        props_text = re.sub(r"//.*", "", props_text)
        props_text = re.sub(r"/\*.*?\*/", "", props_text, flags=re.DOTALL)
        props = ", ".join([p.strip() for p in props_text.split(",") if p.strip()])
    
    # Extract state variables
    state_matches = re.findall(r"const\s+\[\s*(\w+),\s*\w+\s*\]\s*=\s*useState", content)
    state = ", ".join(state_matches) if state_matches else "N/A"
    
    return {"props": props, "state": state}

# ── Main Execution ────────────────────────────────────────────────────────────

def main():
    print("🚀 Generating technical documentation...")
    
    # 1. API Documentation
    api_data = get_api_docs()
    
    # 2. Database Schema
    db_data = get_db_schema()
    
    # 3. Frontend Architecture
    frontend_path = PROJECT_ROOT / "frontend" / "src"
    file_tree = get_file_tree(frontend_path)
    
    major_components = {
        "LiveRadarView.jsx": PROJECT_ROOT / "frontend" / "src" / "views" / "LiveRadarView.jsx",
        "FlightDetails.jsx": PROJECT_ROOT / "frontend" / "src" / "pages" / "FlightDetails.jsx",
        "Map2DView.jsx": PROJECT_ROOT / "frontend" / "src" / "features" / "map" / "Map2DView.jsx"
    }
    
    comp_info = {}
    for name, path in major_components.items():
        comp_info[name] = extract_component_info(path)
        
    # ── Write to Markdown ──────────────────────────────────────────────────────
    
    output_path = PROJECT_ROOT / "docs" / "DPR_Raw_Data.md"
    output_path.parent.mkdir(exist_ok=True)
    
    with open(output_path, "w") as f:
        f.write("# Detailed Project Report: Raw Technical Data\n\n")
        
        # API Endpoints
        f.write("## 1. Backend API Documentation\n\n")
        f.write("| Endpoint | Method | Request Payload | Response Schema |\n")
        f.write("|----------|--------|-----------------|-----------------|\n")
        for api in api_data:
            f.write(f"| {api['Endpoint']} | {api['Method']} | {api['Request Payload']} | {api['Response Schema']} |\n")
        f.write("\n")
        
        # Database Schema
        f.write("## 2. Database Schema (Medallion Architecture)\n\n")
        f.write("| Table | Column Name | Data Type | Constraint |\n")
        f.write("|-------|-------------|-----------|------------|\n")
        for db in db_data:
            f.write(f"| {db['Table']} | {db['Column Name']} | {db['Data Type']} | {db['Constraint']} |\n")
        f.write("\n")
        
        # Frontend Architecture
        f.write("## 3. Frontend Component Architecture\n\n")
        f.write("### File Hierarchy\n")
        f.write("```text\n")
        f.write(file_tree)
        f.write("\n```\n\n")
        
        f.write("### Major Component Details\n\n")
        f.write("| Component | Props | State Variables |\n")
        f.write("|-----------|-------|-----------------|\n")
        for name, info in comp_info.items():
            f.write(f"| {name} | `{info['props']}` | `{info['state']}` |\n")
        f.write("\n")

    print(f"✅ Documentation generated at: {output_path}")

if __name__ == "__main__":
    main()
