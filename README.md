<<<<<<< HEAD
# ✈️ Aviation Reliability Intelligence Platform

A full-stack **aviation intelligence platform** that tracks live flights, visualises global air traffic on a 3D globe (with an interactive 2D map fallback), and uses AI to predict delay risks. Designed for both everyday passengers and aviation professionals.

## 🌟 Platform Overview

| Feature | Description |
|---|---|
| 🌍 **3D Globe & 2D Map** | Canvas-rendered orthographic globe and a seamless, free-wrapping 2D Leaflet map fallback with live aircraft telemetry mapped in real-time. |
| 🔍 **Flight Intelligence** | Search any flight by callsign for live data, AI delay forecast, and routing. Seamlessly navigate to the map with "View on Map" dashboard integration. |
| 📊 **Fleet Analytics** | Delay attribution, health variance trends, airline & airport performance metrics. |
| 🎛️ **Data Console** | Dedicated centralized workspace for real-time telemetry monitoring, providing high-fidelity visibility into the Bronze and Silver data layers. |
| 🚀 **High-End UI** | Minimalist, dark-mode "Synthetic Horizon" UI with precision data visualisations and fluid motion design. |
| 📄 **Technical Report** | Includes a comprehensive 50-page technical report (`project_report`) detailing the project's medallion architecture, ML models, and ingestion pipelines. |

## 🏗️ Architecture Stack

- **Frontend**: React 19, Vite, React Router v7, Recharts, Globe.gl, Leaflet (2D fallback), Tailwind CSS.
- **Backend**: Python 3.12+, FastAPI (Modular Architecture), APScheduler, BeautifulSoup4, SQLAlchemy, Scikit-learn, FlightRadarAPI.
- **Database**: PostgreSQL 16
- **Data Engineering Layer**: Medallion Architecture — Bronze (Raw API payloads), Silver (Cleaned schema with 5-min TTL), Gold (Aggregated analytics), Telemetry (Real-time spatial data).
- **Data Sources**: FlightRadar24 (Primary), OpenSky Network (Telemetry), ADSB.lol (Fallback).

## 📡 Key API Endpoints

### Flight Intelligence
- `GET /flight/{number}`: Get real-time or cached flight state using a highly optimised cache-through architecture.
- `GET /flight/{number}/predict`: Generate AI delay forecasts using Machine Learning.
- `GET /flight/{number}/history`: Retrieve historical telemetry sequence from the Bronze layer.

### Live Telemetry & Pipeline
- `GET /telemetry/live`: Retrieve all active aircraft within a bounding box.
- `GET /telemetry/aircraft/{icao24}`: Fetch precise latest data for a single aircraft.
- `GET /pipeline/status`: Monitor current telemetry pipeline ingestion metrics and health.
- `GET /pipeline/bronze` & `GET /pipeline/silver`: Inspect the raw and cleaned data layers.

### Analytics (Gold Layer)
- `GET /analytics/airline/{code}`: Daily health metrics and delay stats for specific airlines.
- `GET /analytics/airport/{iata}`: Airport departure/arrival trends.
- `GET /analytics/overview`: Overall system tracking metrics.

## 🚀 Quick Start

See [running.md](running.md) for full setup instructions. To quickly launch via Docker:

```bash
# 1. Start Services (Postgres, FastAPI, Metabase)
docker compose up -d --build

# 2. Run schema migrations and train the AI model
docker compose exec api bash -c "python migrate_v2.py && python backend/train_model.py"

# 3. Boot frontend interface
cd frontend
npm install && npm run dev
```

Visit the app at `http://localhost:5173`.
=======
# Aviation-Reliability-Intelligence-System
A full-stack aviation intelligence platform featuring real-time FlightRadar24 telemetry tracking, a Medallion architecture PostgreSQL data pipeline, and predictive machine learning models for flight delay analysis
>>>>>>> 8310136c861c55679a900f946f4d9bdc97868362
