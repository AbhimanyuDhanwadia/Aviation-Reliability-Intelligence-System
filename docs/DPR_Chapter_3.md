# Chapter 3: Predictive Analytics

## 3.1 The AI Reliability Forecast
The Aviation Reliability Intelligence Platform (ARIP) provides users with a forward-looking "Reliability Forecast," predicting potential delays before they are officially announced by airlines. This feature leverages the historical depth of the **Gold Layer** to compute probabilistic outcomes for any given flight route.

---

## 3.2 Gold Layer Integration
The Gold layer serves as the primary feature store for the predictive engine. Unlike the raw telemetry in Bronze, the Gold layer contains daily performance indices for every airline and airport in the network.
- **Route Profiling**: By querying `gold.airport_daily_metrics`, the system identifies systemic bottlenecks (e.g., peak-hour congestion at Mumbai IATA: BOM).
- **Airline Reliability**: Data from `gold.airline_daily_metrics` provides a "Reliability Score" based on an airline's historical on-time percentage and max delay trends.

---

## 3.3 Prediction Logic & Heuristics
The forecast is generated using a hybrid heuristic-stochastic model that evaluates current telemetry against historical norms.

### 3.3.1 Historical Route Dictation
In the absence of live transponder data (Fidelity: `USUAL_ROUTE`), the system dictates the predicted flight state based on the most common historical trajectory for that specific flight number. This ensures the frontend always has a fallback "ghost path" to render, maintaining user engagement even during signal loss.

### 3.3.2 1440-Minute Delay Clamping
To prevent anomalous data spikes (such as technical glitches reporting multi-year delays) from skewing the analytics, the system implements a strict **1440-minute (24-hour) delay clamp**.
- **The Logic**: `delay = max(0, min(raw_delay, 1440))`
- **Rationale**: Any delay exceeding 24 hours is operationally treated as a cancellation rather than a delay, and the platform re-categorizes the flight status accordingly to maintain the integrity of the predictive metrics.

---

## 3.4 Feature Weighting
The final "Reliability Score" presented to the user is a weighted average of:
1.  **Current Delay (40%)**: The real-time delta between scheduled and actual positions.
2.  **Historical Route Performance (30%)**: The average delay for that specific route in the Gold layer.
3.  **Airport Congestion Index (20%)**: Live departure/arrival counts at the origin and destination.
4.  **Weather/Environmental Factors (10%)**: Atmospheric conditions derived from secondary sensor feeds.
