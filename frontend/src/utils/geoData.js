/**
 * geoData.js — Bounding boxes for countries and continent regions.
 *
 * Each entry: [southWestLat, southWestLon, northEastLat, northEastLon]
 * (Matches Leaflet's LatLngBounds constructor: [[sw_lat, sw_lon], [ne_lat, ne_lon]])
 */

// ─── Countries ──────────────────────────────────────────────────────────────
export const COUNTRY_BOUNDS = {
  // Asia
  'India':               [6.5, 68.0, 35.5, 97.5],
  'China':               [18.16, 100.00, 45.00, 125.00], // Tightened to eastern seaboard to exclude India
  'Japan':               [30.00, 130.00, 45.52, 145.82], // Tightened to exclude Korea
  'South Korea':         [33.11, 124.61, 38.61, 130.94],
  'Indonesia':           [-10.9, 95.01, 5.47, 141.01],
  'Thailand':            [5.61, 97.34, 20.46, 105.64],
  'Vietnam':             [8.56, 102.14, 23.39, 109.47],
  'Pakistan':            [23.69, 60.87, 37.09, 77.83],
  'Bangladesh':          [20.74, 88.01, 26.63, 92.67],
  'Sri Lanka':           [5.92, 79.64, 9.84, 81.88],
  'Nepal':               [26.35, 80.06, 30.45, 88.20],
  'Malaysia':            [0.86, 99.64, 7.36, 119.28],
  'Philippines':         [4.59, 114.10, 21.12, 126.60],
  'Singapore':           [1.17, 103.60, 1.47, 104.09],
  'Myanmar':             [9.78, 92.17, 28.54, 101.17],
  'Saudi Arabia':        [16.38, 36.48, 32.16, 55.67],
  'UAE':                 [22.63, 51.56, 26.08, 56.38],
  'Turkey':              [35.82, 25.67, 42.10, 44.83],
  'Iran':                [25.06, 44.03, 39.78, 63.33],
  'Iraq':                [29.07, 38.79, 37.38, 48.57],
  'Israel':              [29.50, 34.27, 33.34, 35.90],
  'Kazakhstan':          [40.57, 50.27, 55.45, 87.36],

  // Europe
  'United Kingdom':      [49.96, -7.57, 58.64, 1.68],
  'France':              [41.36, -4.79, 51.09, 9.56],
  'Germany':             [47.27, 5.87, 55.06, 15.04],
  'Spain':               [35.95, -9.39, 43.75, 3.04],
  'Italy':               [36.62, 6.75, 47.10, 18.52],
  'Netherlands':         [50.75, 3.36, 53.55, 7.23],
  'Belgium':             [49.50, 2.55, 51.50, 6.40],
  'Switzerland':         [45.82, 5.96, 47.81, 10.49],
  'Austria':             [46.38, 9.53, 49.02, 17.16],
  'Poland':              [49.00, 14.12, 54.84, 24.15],
  'Sweden':              [55.34, 11.11, 69.06, 24.17],
  'Norway':              [57.98, 4.50, 71.19, 31.29],
  'Denmark':             [54.56, 8.07, 57.75, 15.19],
  'Finland':             [59.80, 19.32, 70.09, 31.59],
  'Portugal':            [36.84, -9.53, 42.15, -6.19],
  'Greece':              [34.92, 20.15, 41.75, 26.60],
  'Ukraine':             [44.39, 22.14, 52.37, 40.22],
  'Russia':              [41.19, 19.64, 81.86, 180.00],

  // Americas
  'United States':       [18.91, -171.79, 71.36, -66.96],
  'Canada':              [41.68, -141.00, 83.11, -52.64],
  'Mexico':              [14.53, -117.13, 32.72, -86.74],
  'Brazil':              [-33.74, -73.98, 5.27, -34.79],
  'Argentina':           [-55.05, -73.57, -21.78, -53.64],
  'Colombia':            [-4.23, -81.73, 13.39, -66.87],
  'Chile':               [-55.92, -75.64, -17.51, -66.42],
  'Peru':                [-18.35, -81.33, -0.05, -68.67],

  // Africa
  'South Africa':        [-34.83, 16.34, -22.13, 32.89],
  'Nigeria':             [4.27, 2.69, 13.89, 14.68],
  'Ethiopia':            [3.40, 32.99, 14.89, 47.99],
  'Egypt':               [22.00, 24.70, 31.66, 36.90],
  'Kenya':               [-4.67, 33.91, 5.02, 41.90],
  'Morocco':             [27.67, -13.17, 35.93, -0.99],

  // Oceania
  'Australia':           [-43.63, 113.34, -10.67, 153.57],
  'New Zealand':         [-46.64, 166.43, -34.40, 178.57],
};

// ─── Continent / Region presets ─────────────────────────────────────────────
export const REGION_BOUNDS = {
  'South Asia':       [5.00,  60.00, 38.00, 100.00],
  'Southeast Asia':   [-10.00, 95.00, 28.00, 145.00],
  'East Asia':        [18.00, 100.00, 54.00, 148.00], // Tightened to exclude India
  'Middle East':      [12.00, 32.00, 42.00, 63.00],
  'Europe':           [34.00, -12.00, 72.00, 45.00],
  'North America':    [14.00, -170.00, 72.00, -52.00],
  'South America':    [-56.00, -82.00, 13.00, -34.00],
  'Africa':           [-35.00, -18.00, 38.00, 52.00],
  'Oceania':          [-50.00, 110.00, -8.00, 180.00],
  'Central Asia':     [35.00, 46.00, 56.00, 90.00],
  'Global':           [-70.00, -180.00, 75.00, 180.00],
};

/**
 * Convert a flat [s, w, n, e] array to a Leaflet-compatible
 * [[sw_lat, sw_lon], [ne_lat, ne_lon]] structure.
 */
export function toBounds(arr) {
  return [[arr[0], arr[1]], [arr[2], arr[3]]];
}

/**
 * Convert flat [s, w, n, e] to the {lat_min, lat_max, lon_min, lon_max}
 * shape the backend /telemetry/live endpoint expects.
 */
export function toApiParams(arr) {
  return { lat_min: arr[0], lon_min: arr[1], lat_max: arr[2], lon_max: arr[3] };
}

// Default to India
export const DEFAULT_BOUNDS = COUNTRY_BOUNDS['India'];
