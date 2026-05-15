# Chapter 2: System Architecture

## 2.1 Architectural Overview
The Aviation Reliability Intelligence Platform (ARIP) is built on a high-concurrency, data-centric architecture designed to bridge the gap between commercial flight schedules and real-time transponder telemetry. The system follows a modular "n-tier" structure, separating data acquisition, persistent storage, business logic, and high-fidelity visualization.

At its core, the platform operates on a **Cache-Through Medallion Architecture**, ensuring that every byte of data is logged in its raw form (Bronze) before being refined for operational use (Silver) and aggregated for high-level analytics (Gold).

---

## 2.2 The Medallion Data Foundation
The persistence layer is managed via a PostgreSQL database structured into three distinct logical layers, ensuring data integrity and lineage.

### 2.2.1 Bronze Layer: Raw Ingestion
Every request made to external providers (FlightRadar24, OpenSky, ADSB.lol) is stored in its raw, immutable JSONB format within the `bronze.api_responses` table. This provides a "Point-in-Time" recovery capability and allows for historical replay of telemetry events.

### 2.2.2 Silver Layer: Operational Cache
The `silver.flight_cache` table acts as the system's "Ground Truth" for active operations. It implements an idempotent UPSERT pattern where flight details are updated every 5 minutes. This layer normalizes disparate API responses into a unified schema containing:
- **Commercial Metadata**: Airline codes, aircraft types, and scheduled timings.
- **Physics State**: Live latitude, longitude, altitude, and velocity.
- **Source Lineage**: A foreign key reference back to the originating Bronze record.

### 2.2.3 Gold Layer: Analytical Aggregates
The Gold layer (`gold.airline_daily_metrics`, `gold.airport_daily_metrics`) contains pre-aggregated performance data. This allows the frontend to render complex analytics dashboards—such as average airline delay trends—with sub-millisecond latency by avoiding expensive on-the-fly joins across millions of telemetry rows.

---

## 2.3 The Processing Engine: FastAPI & Hybrid Search Resolver
The backend, powered by FastAPI, serves as the orchestration layer between the database and the client.

### 2.3.1 The Hybrid Search Resolver
One of the primary challenges in aviation data is the lack of a single canonical identifier for a "flight." Users may input an IATA code (`6E2187`), an ICAO callsign (`IGO2187`), or even fuzzy variants (`IG-2187`).

The **Hybrid Search Resolver** implements a multi-stage cascade logic:
1.  **Sanitization**: All non-alphanumeric characters are stripped.
2.  **Normalization**: The system uses a prefix-matching engine to map 2-letter IATA codes to 3-letter ICAO codes.
3.  **Fuzzy Search**: If no exact match is found, the resolver attempts to match based on common airline aliases (e.g., "Indigo" -> "IGO").
4.  **Cache Discovery**: Once a canonical ICAO callsign is resolved, the system queries the Silver layer to check for a fresh (TTL < 5m) record before initiating an external API fetch.

---

## 2.4 The Telemetry Engine: Dual-Fetch & Merge Protocol
To ensure 100% telemetry uptime, even during provider rate-limits, the platform utilizes a proprietary **Dual-Fetch & Merge Protocol**.

### 2.4.1 Parallel Acquisition
When a flight is requested, the system simultaneously initiates two data acquisition paths:
- **Path A (Commercial/Direct)**: A direct search via the FlightRadar24 API to retrieve deep schedule data (terminals, gates, aircraft age).
- **Path B (Physics/Transponder)**: A query against the local `telemetry.live_positions` table, which is continuously populated by background harvesters fetching raw ADS-B data from OpenSky and ADSB.lol.

### 2.4.2 State Merging
The backend then merges these streams into a single "Enriched State" object. If Path A fails (due to rate limits), Path B provides the live location. If Path B is missing (due to transponder dead-zones), Path A provides the factual itinerary. The resulting "Fidelity" flag (`LIVE`, `FACTUAL`, or `USUAL_ROUTE`) informs the frontend on how to render the aircraft's certainty.

---

## 2.5 Presentation Layer: React & MapLibre
The frontend is a cinematic React application that visualizes the telemetry engine's output.

- **MapLibre GL 2D Engine**: Replaces traditional 3D globes for a high-performance, low-latency 2D radar view. It uses a "Viewport-Based Polling" strategy, only fetching telemetry for aircraft currently within the user's camera bounds.
- **Reactive State Management**: Uses a custom `useMapTelemetry` hook to sync the backend's Dual-Fetch responses with the map's marker system, ensuring smooth, non-jittery aircraft movement even at 1-second update intervals.
- **Analytic Visualization**: Leverages Recharts to render the historical delay trends stored in the Gold layer, providing users with predictive insights into flight reliability.
