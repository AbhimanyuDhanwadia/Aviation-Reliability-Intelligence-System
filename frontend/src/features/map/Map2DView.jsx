import React, { useEffect, useRef } from "react";
import { hashCallsignToRoute } from "../../utils/airports";

export default function Map2DView({
  cameraCommand,    // { bounds: [S,W,N,E], timestamp: number } — fires camera once per selection
  pointsData,
  arcsData,
  onSelectFlight,
  selectedFlight,
  onViewportChange, // (flat: [S, W, N, E]) => void
}) {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  // ── Camera lock: only fly when the USER selects a new callsign ───────────
  const lastFlownCallsign = useRef(null);

  useEffect(() => {
    if (mapRef.current) return; // initialize map only once
    
    // Check if maplibregl is loaded from CDN
    if (!window.maplibregl) {
      console.error("MapLibre GL JS is not loaded. Check network or index.html script tags.");
      return;
    }

    mapRef.current = new window.maplibregl.Map({
      container: mapContainer.current,
      style: `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${import.meta.env.VITE_MAPTILER_KEY}`,
      center: [79, 22], // Default: India
      zoom: 4,
      attributionControl: false
    });

    // ── Zoom controls (+ / −, no compass) ───────────────────────────────────
    mapRef.current.addControl(
      new window.maplibregl.NavigationControl({ showCompass: false }),
      'top-right'
    );

    // ── Dynamic metric scale bar ─────────────────────────────────────────────
    mapRef.current.addControl(
      new window.maplibregl.ScaleControl({ maxWidth: 150, unit: 'metric' }),
      'bottom-right'
    );

    mapRef.current.on('load', () => {
      // Add arcs source and layer once loaded
      if (!mapRef.current.getSource('arcs')) {
        mapRef.current.addSource('arcs', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });
        mapRef.current.addLayer({
          id: 'arcs-layer',
          type: 'line',
          source: 'arcs',
          paint: {
            'line-color': '#00ff80',
            'line-width': 1,
            'line-opacity': 0.3,
            'line-dasharray': [4, 4]
          }
        });
      }

      // ── Dynamic viewport polling ────────────────────────────────────────
      const emitViewport = (e) => {
        if (!mapRef.current || !onViewportChangeRef.current) return;
        // ⚠️  Only fire for genuine user interactions, NOT programmatic camera moves
        // (fitBounds / flyTo do not populate e.originalEvent)
        if (!e?.originalEvent) return;
        // Safety cap: skip when zoomed out too far (would query a hemisphere)
        if (mapRef.current.getZoom() < 3) return;
        const b = mapRef.current.getBounds();
        onViewportChangeRef.current([
          b.getSouth(),
          b.getWest(),
          b.getNorth(),
          b.getEast(),
        ]);
      };

      // Seed initial viewport once (programmatic, so bypass the guard)
      (() => {
        if (mapRef.current.getZoom() < 3) return;
        const b = mapRef.current.getBounds();
        onViewportChangeRef.current?.([
          b.getSouth(), b.getWest(), b.getNorth(), b.getEast(),
        ]);
      })();

      mapRef.current.on('moveend', emitViewport);
      mapRef.current.on('zoomend', emitViewport);
    });
  }, []); // onViewportChange intentionally omitted — stable ref pattern below

  // Keep the viewport callback ref fresh without re-registering map listeners
  const onViewportChangeRef = useRef(onViewportChange);
  useEffect(() => { onViewportChangeRef.current = onViewportChange; }, [onViewportChange]);

  // ── Camera: execute a region/country command — fires ONLY when timestamp changes ──
  useEffect(() => {
    if (!mapRef.current || !cameraCommand?.bounds) return;
    const [s, w, n, e] = cameraCommand.bounds;
    mapRef.current.fitBounds(
      [[w, s], [e, n]],
      { padding: 50, duration: 1000 }
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraCommand?.timestamp]); // scalar — never re-fires from programmatic moveend

  // ── Camera: fly to a newly selected flight — one-shot per callsign ────────
  useEffect(() => {
    if (!mapRef.current) return;

    const callsign = selectedFlight?.callsign ?? null;

    // Reset lock when user dismisses the panel
    if (!callsign) {
      lastFlownCallsign.current = null;
      return;
    }

    // Only fly when the callsign is new (blocks polling-triggered re-renders)
    if (callsign !== lastFlownCallsign.current) {
      const lat = selectedFlight.latitude ?? selectedFlight.lat;
      const lng = selectedFlight.longitude ?? selectedFlight.lng;
      if (lat && lng) {
        mapRef.current.flyTo({ center: [lng, lat], zoom: 8, duration: 1000 });
      }
      lastFlownCallsign.current = callsign;
    }
  }, [selectedFlight]); 

  // Update Arcs
  useEffect(() => {
    if (!mapRef.current || !mapRef.current.isStyleLoaded()) return;
    const source = mapRef.current.getSource('arcs');
    if (source) {
      source.setData({
        type: 'FeatureCollection',
        features: arcsData.map(arc => ({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [arc.startLng, arc.startLat],
              [arc.endLng, arc.endLat]
            ]
          }
        }))
      });
    }
  }, [arcsData]);

  // Update Markers
  useEffect(() => {
    if (!mapRef.current) return;
    
    const currentIds = new Set();
    
    pointsData.forEach((pt, i) => {
      if (!pt.lat || !pt.lng || (pt.lat === 0 && pt.lng === 0)) return;
      const flight = pt.flight;
      const id = flight?.icao24 || `flight-${i}`;
      currentIds.add(id);
      
      let track = flight?.true_track || 0;
      try {
        const route = hashCallsignToRoute(flight.callsign);
        const startLat = route.depCoords.lat;
        const startLng = route.depCoords.lng;
        const endLat = pt.lat;
        const endLng = pt.lng;
        
        const toRad = (deg) => (deg * Math.PI) / 180;
        const toDeg = (rad) => (rad * 180) / Math.PI;
        
        const lat1 = toRad(startLat);
        const lat2 = toRad(endLat);
        const dLng = toRad(endLng - startLng);
        
        const y = Math.sin(dLng) * Math.cos(lat2);
        const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
        
        track = (toDeg(Math.atan2(y, x)) + 360) % 360;
      } catch (err) {
        // Fallback to true_track if calculation fails
      }
      const htmlContent = `
        <div style="transform: rotate(${track}deg); display: flex; width: 24px; height: 24px; align-items: center; justify-content: center;">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#4ade80" style="width: 20px; height: 20px; filter: drop-shadow(0 0 4px rgba(74, 222, 128, 0.6))">
            <path d="M21,16v-2l-8-5V3.5C13,2.67 12.33,2 11.5,2S10,2.67 10,3.5V9l-8,5v2l8-2.5V19l-2,1.5V22l3.5-1l3.5,1v-1.5L13,19v-5.5L21,16z"/>
          </svg>
        </div>
      `;
      
      if (!markersRef.current[id]) {
        // Create custom element
        const el = document.createElement('div');
        el.style.width = '24px';
        el.style.height = '24px';
        el.style.cursor = 'pointer';
        
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectFlight(flight);
        });
        
        el.innerHTML = htmlContent;
        
        const marker = new window.maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([pt.lng, pt.lat])
          .addTo(mapRef.current);
          
        markersRef.current[id] = { marker, el, flight };
      } else {
        // Update existing marker
        const { marker, el } = markersRef.current[id];
        marker.setLngLat([pt.lng, pt.lat]);
        el.innerHTML = htmlContent;
      }
    });
    
    // Remove stale markers
    Object.keys(markersRef.current).forEach(id => {
      if (!currentIds.has(id)) {
        markersRef.current[id].marker.remove();
        delete markersRef.current[id];
      }
    });
    
  }, [pointsData]);

  return (
    <div style={{ height: "100vh", width: "100vw", background: "#030508" }}>
      <div ref={mapContainer} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
