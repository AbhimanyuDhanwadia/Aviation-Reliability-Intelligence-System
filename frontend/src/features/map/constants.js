import { API_BASE_URL } from '../../config';

export const API_BASE = API_BASE_URL;

export const REGION_PRESETS = {
  global: {
    label: "Global",
    bounds: { lat_min: -90, lat_max: 90, lon_min: -180, lon_max: 180 },
    center: { lat: 20, lng: 0, altitude: 1.6 },
    leaflet: { center: [20, 0], zoom: 2 },
  },
  india: {
    label: "India",
    bounds: { lat_min: 8, lat_max: 35, lon_min: 68, lon_max: 97 },
    center: { lat: 22, lng: 79, altitude: 1.6 },
    leaflet: { center: [22, 79], zoom: 4 },
  },
  europe: {
    label: "Europe",
    bounds: { lat_min: 35, lat_max: 60, lon_min: -10, lon_max: 40 },
    center: { lat: 48, lng: 5, altitude: 1.2 },
    leaflet: { center: [48, 5], zoom: 4 },
  },
};

export const DEFAULT_REGION = "india";
