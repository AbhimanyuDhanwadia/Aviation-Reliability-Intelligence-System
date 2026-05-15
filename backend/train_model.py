"""
train_model.py
================
Trains the flight delay prediction model using logistical features from the 
enriched commercial data in the local PostgreSQL database (silver layer).

Features used:
- departure_airport (one-hot encoded)
- arrival_airport (one-hot encoded)
- airline (extracted from callsign/flight_number, one-hot encoded)
- hour (extracted from scheduled_departure)
- day_of_week (extracted from scheduled_departure)

Target:
- delay_minutes (filled with 0 if NaN)

Since the sandbox prevents DB access via localhost, run this manually from your terminal:
    source venv/bin/activate
    cd backend
    python train_model.py
"""

import os
import sys
import datetime
from pathlib import Path

import pandas as pd
import joblib
from sqlalchemy import text
from sklearn.ensemble import RandomForestRegressor

# Setup paths so we can import core.database
ROOT = Path(__file__).resolve().parent.parent
BACKEND = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND))

try:
    from core.database import get_engine
except ImportError:
    print("Could not import core.database. Make sure you run this script from inside the backend/ directory.")
    sys.exit(1)

def main():
    print("Starting ML Model Training Pipeline (Logistical Features)...")
    
    # 1. Connect to Database and Extract Data
    print("Connecting to the database...")
    engine = get_engine()
    
    query = """
        SELECT 
            flight_number,
            departure_airport,
            arrival_airport,
            scheduled_departure,
            estimated_delay_minutes as delay_minutes
        FROM silver.flight_cache
        WHERE scheduled_departure IS NOT NULL
    """
    
    try:
        df = pd.read_sql(query, engine)
        print(f"Extracted {len(df)} records from silver.flight_cache.")
    except Exception as e:
        print(f"Failed to query the database: {e}")
        print("Ensure the database is running and accessible.")
        sys.exit(1)
        
    if df.empty:
        print("No training data found (0 records). Cannot train model.")
        sys.exit(1)

    # 2. Feature Engineering
    print("Engineering features...")
    
    # Target variable
    df['delay_minutes'] = df['delay_minutes'].fillna(0)
    y = df['delay_minutes']
    
    # Extract time features
    df['scheduled_departure'] = pd.to_datetime(df['scheduled_departure'])
    df['hour'] = df['scheduled_departure'].dt.hour
    df['day_of_week'] = df['scheduled_departure'].dt.dayofweek
    
    # Extract airline from flight_number (callsign). Typically first 2-3 characters.
    # Assuming first 3 letters are the airline ICAO code or first 2 are IATA.
    # To be safe, we'll extract letters from the start.
    df['airline'] = df['flight_number'].str.extract(r'^([A-Za-z]+)')
    
    # Select our categorical features to one-hot encode
    categorical_cols = ['departure_airport', 'arrival_airport', 'airline']
    
    # Create the feature matrix
    X_base = df[['hour', 'day_of_week'] + categorical_cols].copy()
    
    # One-hot encode the categorical features
    X = pd.get_dummies(X_base, columns=categorical_cols, dummy_na=False)
    
    print(f"Feature engineering complete. Matrix shape: {X.shape}")
    
    # 3. Model Training
    print("Training RandomForestRegressor...")
    model = RandomForestRegressor(
        n_estimators=100,
        max_depth=10,
        random_state=42,
        n_jobs=-1
    )
    
    model.fit(X, y)
    print("Model training completed.")
    
    # 4. Save Artifacts
    model_path = ROOT / "flight_delay_model.pkl"
    features_path = ROOT / "model_features.pkl"
    
    print(f"Saving model to {model_path}...")
    joblib.dump(model, str(model_path))
    
    print(f"Saving feature names to {features_path}...")
    features_list = X.columns.tolist()
    joblib.dump(features_list, str(features_path))
    
    print("Done! The new logistical model is ready to use.")

if __name__ == "__main__":
    main()
