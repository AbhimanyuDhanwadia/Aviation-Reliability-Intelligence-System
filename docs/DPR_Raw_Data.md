# Detailed Project Report: Raw Technical Data

## 1. Backend API Documentation

| Endpoint | Method | Request Payload | Response Schema |
|----------|--------|-----------------|-----------------|
| `/` | GET | N/A | JSON |
| `/health` | GET | N/A | JSON |
| `/pipeline/bronze` | GET | N/A | JSON |
| `/pipeline/silver` | GET | N/A | JSON |
| `/pipeline/status` | GET | N/A | JSON |
| `/flight/{flight_number}` | GET | Path params: flight_number | JSON |
| `/flight/{flight_number}/history` | GET | Path params: flight_number | JSON |
| `/flight/{flight_number}/summary` | GET | Path params: flight_number | JSON |
| `/flight/{flight_number}/predict` | GET | Path params: flight_number | JSON |
| `/telemetry/live` | GET | N/A | JSON |
| `/telemetry/aircraft/{icao24}` | GET | Path params: icao24 | JSON |
| `/telemetry/recent` | GET | N/A | JSON |
| `/telemetry/stats` | GET | N/A | JSON |
| `/analytics/airline/{airline_code}` | GET | Path params: airline_code | JSON |
| `/analytics/airport/{airport_iata}` | GET | Path params: airport_iata | JSON |
| `/analytics/overview` | GET | N/A | JSON |
| `/telemetry/find/{callsign}` | GET | Path params: callsign | JSON |

## 2. Database Schema (Medallion Architecture)

| Table | Column Name | Data Type | Constraint |
|-------|-------------|-----------|------------|
| bronze.api_responses | response_id | BIGSERIAL | PK |
| bronze.api_responses | flight_number | VARCHAR(10) | - |
| bronze.api_responses | raw_payload | JSONB | - |
| bronze.api_responses | fetched_at | TIMESTAMPTZ | - |
| silver.flight_cache | airline_code | VARCHAR(4) | - |
| silver.flight_cache | aircraft_type | VARCHAR(10) | - |
| silver.flight_cache | departure_airport | CHAR(3) | - |
| silver.flight_cache | arrival_airport | CHAR(3) | - |
| silver.flight_cache | scheduled_departure | TIMESTAMPTZ | - |
| silver.flight_cache | estimated_delay_minutes | INTEGER | - |
| silver.flight_cache | status | VARCHAR(20) | - |
| silver.flight_cache | source_response_id | BIGINT | FK -> bronze.api_responses(response_id) |
| silver.flight_cache | updated_at | TIMESTAMPTZ | - |
| silver.flight_cache | latitude | DOUBLE | - |
| silver.flight_cache | longitude | DOUBLE | - |
| silver.flight_cache | altitude | INTEGER | - |
| silver.flight_cache | velocity | INTEGER | - |
| silver.flight_cache | track | INTEGER | - |
| telemetry.live_positions | position_id | BIGSERIAL | PK |
| telemetry.live_positions | icao24 | VARCHAR(6) | - |
| telemetry.live_positions | callsign | VARCHAR(10) | - |
| telemetry.live_positions | latitude | DOUBLE | - |
| telemetry.live_positions | longitude | DOUBLE | - |
| telemetry.live_positions | baro_altitude | DOUBLE | - |
| telemetry.live_positions | velocity | DOUBLE | - |
| telemetry.live_positions | track | DOUBLE | - |
| telemetry.live_positions | on_ground | BOOLEAN | - |
| telemetry.live_positions | source | VARCHAR(20) | - |
| telemetry.live_positions | observed_at | TIMESTAMPTZ | - |
| telemetry.live_positions | ingested_at | TIMESTAMPTZ | - |
| gold.airline_daily_metrics | metric_date | DATE | - |
| gold.airline_daily_metrics | airline_code | VARCHAR(4) | - |
| gold.airline_daily_metrics | total_flights | INTEGER | - |
| gold.airline_daily_metrics | avg_delay_min | DOUBLE | - |
| gold.airline_daily_metrics | max_delay_min | INTEGER | - |
| gold.airline_daily_metrics | cancellation_count | INTEGER | - |
| gold.airline_daily_metrics | on_time_pct | DOUBLE | - |
| gold.airport_daily_metrics | metric_date | DATE | - |
| gold.airport_daily_metrics | airport_iata | CHAR(3) | - |
| gold.airport_daily_metrics | departures | INTEGER | - |
| gold.airport_daily_metrics | arrivals | INTEGER | - |
| gold.airport_daily_metrics | avg_delay_min | DOUBLE | - |

## 3. Frontend Component Architecture

### File Hierarchy
```text
- src/
  - tailwind-output.css
  - App.css
  - index.css
  - main.jsx
  - App.jsx
  - features/
    - map/
      - useMapTelemetry.js
      - constants.js
      - Map2DView.jsx
  - utils/
    - gsap.js
    - geoData.js
    - airports.js
  - components/
    - Preloader.jsx
    - TopNav.jsx
    - Navbar.css
    - GrainOverlay.jsx
    - PageTransition.jsx
    - FloatingTabNav.jsx
    - Navbar.jsx
  - views/
    - FleetAnalyticsView.jsx
    - TrackFlightView.jsx
    - OverviewView.jsx
    - DataConsoleView.jsx
    - LiveRadarView.jsx
  - assets/
    - react.svg
  - pages/
    - Analytics.jsx
    - LivePipeline.jsx
    - LiveMapRebuilt.jsx
    - FlightDetails.jsx
    - Dashboard.jsx
    - LandingPage.jsx
    - LiveMap.css
    - Analytics.css
```

### Major Component Details

| Component | Props | State Variables |
|-----------|-------|-----------------|
| LiveRadarView.jsx | `value, onChange, onSelect` | `open, recent, open, cameraCommand, visibleBounds, searchQuery, selectedFlight, countryQuery, regionSelection, revealed, searchLoading` |
| FlightDetails.jsx | `` | `data, history, summary, loading, error` |
| Map2DView.jsx | `cameraCommand, pointsData, arcsData, onSelectFlight, selectedFlight, onViewportChange` | `N/A` |

