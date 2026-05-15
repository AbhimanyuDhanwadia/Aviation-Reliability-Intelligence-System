# 🛫 Running the Aviation Reliability Intelligence Platform

Step-by-step guide to get the platform running **from scratch** on a local Mac.

---

## Prerequisites

| Requirement | Check |
|---|---|
| **Python 3.12+** | `python3 --version` |
| **Node.js 18+ & npm** | `node -v` and `npm -v` |
| **PostgreSQL** running | `pg_isready` should print "accepting connections" |
| **Docker & Docker Compose** | (Optional, for Docker setup strategy) |

---

## 🔑 Environment Secrets (OpenSky & DB)

To fetch live flight telemetry without encountering strict rate limits, you should register for a free account at [OpenSky Network](https://opensky-network.org/). 

Create a `.env` file in the project's root directory:
```bash
DATABASE_URL=postgresql://etl_admin:supersecretpassword@localhost:5432/airline_metrics_db
OPENSKY_USER=your_opensky_username
OPENSKY_PASS=your_opensky_password
```
*(If you omit the OpenSky credentials, the platform will still work by falling back to ADSB.lol and anonymous rate limits. The telemetry ingestion interval gracefully handles these limits to maintain stability).*

---

## 🚀 Option A — Docker (Recommended)

### 1. Start the infrastructure
Spin up the database, API backend, and Metabase using docker-compose.
```bash
docker compose up -d --build
```

### 2. Run migrations & train the AI predictive model
Our app requires `migrate_v2.py` and `backend/train_model.py` to seed metadata and train the ML model.
```bash
docker compose exec api bash -c "python migrate_v2.py && python backend/train_model.py"
```

### 3. Start the Frontend (Locally)
```bash
cd frontend
npm install
npm run dev
```

---

## 🛠️ Option B — Local Setup

### 1. Database Setup
```bash
createdb airline_metrics_db
export DATABASE_URL=postgresql://etl_admin:supersecretpassword@localhost:5432/airline_metrics_db
psql "$DATABASE_URL" -f schema.sql
```

### 2. Backend API Setup
Set up the Python isolated environment and run backend preparation scripts:
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Run migrations and train the prediction models
python migrate_v2.py
python backend/train_model.py

# Start the API server using the automation script
./start_backend.sh
```

### 3. Frontend Setup
In a new, separate terminal window:
```bash
cd frontend
npm install
npm run dev
```

---

## 🎯 Access Points

| Service | URL | Description |
|---|---|---|
| **Frontend UI** | [http://localhost:5173](http://localhost:5173) | Main application / 3D & 2D Maps / Flight Dashboard |
| **Data Console** | [http://localhost:5173/live-pipeline](http://localhost:5173/live-pipeline) | Real-time Telemetry Inspection Workspace |
| **API Server** | [http://localhost:8000](http://localhost:8000) | FastAPI Backend Base URL |
| **API Docs** | [http://localhost:8000/docs](http://localhost:8000/docs) | Swagger UI (FastAPI Docs) |
| **Metabase BI** | [http://localhost:3000](http://localhost:3000) | (Docker only) Complex Query Visualisation |

---

## 🛑 Troubleshooting Common Issues

- **`ModuleNotFoundError` during backend boot**: Ensure your virtual environment is activated (`source venv/bin/activate`) and you have freshly run `pip install -r requirements.txt`.
- **Database connection failed**: Make sure PostgreSQL is running (`brew services start postgresql@16`) and your `.env` contains the correct `DATABASE_URL`.
- **Port 8000 already in use**: `start_backend.sh` will automatically attempt to kill zombie processes on port 8000.
- **Missing `/telemetry/live` predictions**: Wait 1–2 minutes for the background scheduler to complete its first harvest cycle.
