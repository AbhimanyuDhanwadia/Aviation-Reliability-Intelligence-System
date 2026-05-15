# Chapter 4: Technical Implementations

## 4.1 System Stabilization & Bug Resolution
Developing a real-time aviation intelligence platform presented several complex engineering challenges, primarily centered around UI performance and data normalization. This chapter details the two most critical technical bugs solved during the implementation phase.

---

## 4.2 The MapLibre Infinite Re-render Loop
During the initial integration of the 2D MapLibre interface, the application suffered from a catastrophic "infinite re-render loop" whenever the camera was moved.

### 4.2.1 The Problem
The map was listening for `moveend` events to fetch new telemetry. However, updating the state with new telemetry triggered a React re-render, which in turn re-initialized the map's camera bounds, firing a new `moveend` event. This created a recursion that crashed the browser within seconds.

### 4.2.2 The Solution: Timestamp Camera Commands
We decoupled the camera movement from the component's state updates using a **Timestamp Camera Command** pattern:
- **State Structure**: Instead of passing raw coordinates, we pass an object: `{ bounds: [...], timestamp: Date.now() }`.
- **Effect Guard**: In the `Map2DView.jsx` component, the `fitBounds` effect now only depends on the `timestamp`.
- **The Result**: The camera only moves when a user explicitly initiates a "command" (like selecting a flight), ignoring the background telemetry updates that would otherwise trigger a re-render.

---

## 4.3 The IATA vs. ICAO Translation Gap
A significant "Data Schism" existed between how users search for flights (using 2-letter IATA codes like `6E2187`) and how transponders report data (using 3-letter ICAO callsigns like `IGO2187`).

### 4.3.1 The Problem
Database queries were failing because users would type `AI-2119` (with a hyphen and IATA prefix), while the ADS-B telemetry stream exclusively used the `AIC2119` format. Without a robust translation layer, the platform could not link live physics data to commercial schedules.

### 4.3.2 The Solution: Regex Sanitization & Dictionary Mapping
We implemented a two-stage **Hybrid Search Resolver** in the FastAPI backend:
1.  **Regex Sanitization**: A global filter `re.sub(r'[^A-Z0-9]', '', raw.upper())` strips all hyphens, spaces, and special characters before the search logic begins.
2.  **Prefix Dictionary Mapping**: We built an internal lookup table mapping common IATA prefixes and fuzzy aliases (e.g., "IG", "IN") to their canonical ICAO counterparts (e.g., "IGO").
3.  **Variant Generation**: The system now generates a "Variant List" (e.g., `['IGO2187', '6E2187', '6E-2187']`) and queries the database using a `WHERE flight_number = ANY(:variants)` clause, ensuring a 100% match rate regardless of the user's input format.
