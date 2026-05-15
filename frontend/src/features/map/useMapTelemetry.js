import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import axios from "axios";
import { API_BASE } from "./constants";
import { toApiParams } from "../../utils/geoData";

/**
 * useMapTelemetry
 *
 * @param {number[]} bounds  Flat [southLat, westLon, northLat, eastLon] array.
 *                           Changing this triggers an immediate re-fetch.
 * @param {number}   pollMs  Silent background poll interval (default 10 s).
 */
export function useMapTelemetry(bounds, country, pollMs = 10000) {
  const [aircraft,   setAircraft]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState("");
  const [lastUpdate, setLastUpdate] = useState(null);
  const [stats,      setStats]      = useState(null);

  const params = useMemo(() => {
    const p = toApiParams(bounds);
    if (country) {
      p.country = country;
      p.priority = true;
    }
    return p;
  }, [bounds, country]);

  const abortControllerRef = useRef(null);

  const fetchTelemetry = useCallback(
    async (silent = false) => {
      // Cancel any in-flight request to prevent race conditions
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      if (!silent) setLoading(true);
      try {
        const { data } = await axios.get(`${API_BASE}/telemetry/live`, {
          params,
          timeout: 8000,
          signal: abortControllerRef.current.signal,
        });
        setAircraft(data.aircraft || []);
        setLastUpdate(new Date().toISOString());
        setError("");
      } catch (err) {
        if (axios.isCancel(err)) {
          // Ignore cancelled requests
          return;
        }
        setError("Failed to fetch live telemetry.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [params]
  );

  // Re-fetch immediately whenever bounds change
  useEffect(() => {
    // Do not clear the aircraft array to prevent map icons from blinking
    fetchTelemetry(true); // Silent fetch on pan/zoom
    const id = setInterval(() => fetchTelemetry(true), pollMs);
    return () => clearInterval(id);
  }, [fetchTelemetry, pollMs]);

  // Slower stats poll — independent of bounds changes
  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        const { data } = await axios.get(`${API_BASE}/telemetry/stats`, { timeout: 8000 });
        if (!cancelled) setStats(data);
      } catch {
        if (!cancelled) setStats(null);
      }
    };
    fetchStats();
    const id = setInterval(fetchStats, 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return {
    aircraft,
    loading,
    error,
    lastUpdate,
    stats,
    refresh: () => fetchTelemetry(false),
  };
}
