import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Map as MapLibreMap, NavigationControl, Marker, LngLatBounds, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { io } from 'socket.io-client';
import {
  Search,
  Navigation,
  X,
  Compass,
  Radio,
  Lock,
  Crosshair,
  MapPin,
  Calendar,
  ExternalLink,
  AlertTriangle,
  List,
  Map as MapIcon,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Play,
  Square,
  LocateFixed,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Building2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE, apiFetch } from '../lib/api';

setWorkerUrl(maplibreWorkerUrl);

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

const OSM_STREET_STYLE = {
  version: 8,
  sources: {
    'osm-tiles': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }
  },
  layers: [
    {
      id: 'osm-tiles-layer',
      type: 'raster',
      source: 'osm-tiles',
      minzoom: 0,
      maxzoom: 22
    }
  ]
};

const ESRI_SATELLITE_STYLE = {
  version: 8,
  sources: {
    'esri-imagery': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Tiles &copy; Esri &mdash; Maxar, Earthstar Geographics'
    }
  },
  layers: [
    {
      id: 'esri-imagery-layer',
      type: 'raster',
      source: 'esri-imagery',
      minzoom: 0,
      maxzoom: 22
    }
  ]
};

function getStyleSpec(mode) {
  if (mode === 'satellite') return ESRI_SATELLITE_STYLE;
  if (mode === 'vector') return OPENFREEMAP_STYLE;
  return OSM_STREET_STYLE;
}

// Exact OpenStreetMap campus perimeter polygon for Ahmedabad University (Navrangpura) [lat, lng]
const AU_BOUNDARY_LATLNG = [
  [23.0382776, 72.5507198],
  [23.0376792, 72.5507543],
  [23.0376761, 72.5511199],
  [23.0367949, 72.5511092],
  [23.0367540, 72.5507745],
  [23.0355567, 72.5509128],
  [23.0357781, 72.5535619],
  [23.0364247, 72.5535178],
  [23.0365382, 72.5547543],
  [23.0371380, 72.5546256],
  [23.0377298, 72.5545813],
  [23.0387625, 72.5545053],
  [23.0387830, 72.5518838],
  [23.0387951, 72.5511072],
  [23.0387868, 72.5507444]
];

const AU_CENTER = { lat: 23.0373, lng: 72.5528 };
const AU_MAIN_GATE_FALLBACK = { lat: 23.0386, lng: 72.5536 };

const AU_SAFE_BOUNDS = {
  minLat: 23.0350,
  maxLat: 23.0394,
  minLng: 72.5501,
  maxLng: 72.5554
};

function isInsideAuBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= AU_SAFE_BOUNDS.minLat &&
    lat <= AU_SAFE_BOUNDS.maxLat &&
    lng >= AU_SAFE_BOUNDS.minLng &&
    lng <= AU_SAFE_BOUNDS.maxLng
  );
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getCategoryVisual(categoryName = '', locName = '') {
  const cat = String(categoryName).toLowerCase();
  const name = String(locName).toLowerCase();
  if (name.includes('gate') || name.includes('reception')) {
    return { color: '#0f766e', svgPath: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6' };
  }
  if (cat.includes('tech') || cat.includes('lab') || name.includes('prayas')) {
    return { color: '#0284c7', svgPath: 'M9 3v2m6-2v2M9 19v2m6-2v2M3 9h2m-2 6h2m14-6h2m-2 6h2M7 7h10v10H7z' };
  }
  if (cat.includes('food') || cat.includes('cafe') || name.includes('cafeteria')) {
    return { color: '#ea580c', svgPath: 'M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z' };
  }
  if (cat.includes('librar') || cat.includes('study')) {
    return { color: '#059669', svgPath: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' };
  }
  if (cat.includes('sport') || cat.includes('recreation')) {
    return { color: '#db2777', svgPath: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M6 4h12v5a6 6 0 0 1-12 0V4zM12 15v5M8 20h8' };
  }
  if (cat.includes('health') || cat.includes('support')) {
    return { color: '#7c3aed', svgPath: 'M12 5v14M5 12h14' };
  }
  return { color: '#2563eb', svgPath: 'M22 10v6M2 10l10-5 10 5-10 5zM6 12v5c3 3 9 3 12 0v-5' };
}

function buildSvgTeardropMarker(visual, title, isSelected, isRouteDest = false) {
  const root = document.createElement('button');
  root.type = 'button';
  root.title = title;
  root.style.cssText =
    'background:transparent;border:0;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;transform-origin:bottom center;';

  const size = isSelected || isRouteDest ? 36 : 28;
  const fill = isRouteDest ? '#dc2626' : visual.color;
  const ring = isSelected
    ? '0 0 0 4px rgba(244, 208, 0, 0.9), 0 8px 18px rgba(0,0,0,0.35)'
    : '0 3px 10px rgba(0,0,0,0.28)';

  const badge = document.createElement('div');
  badge.style.cssText = `width:${size}px;height:${size}px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${fill};border:2px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;transition:all 0.18s ease;`;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', isSelected || isRouteDest ? '15' : '12');
  svg.setAttribute('height', isSelected || isRouteDest ? '15' : '12');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#ffffff');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.style.transform = 'rotate(45deg)';

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', visual.svgPath);
  svg.appendChild(path);
  badge.appendChild(svg);
  root.appendChild(badge);

  // Google-Maps style: show label pill cleanly only for selected / destination POI so pins never pile up
  if (isSelected || isRouteDest) {
    const label = document.createElement('span');
    label.textContent = title.length > 26 ? `${title.slice(0, 24)}…` : title;
    label.style.cssText =
      'margin-top:6px;background:#0A0A0A;color:#F4D000;font-size:10px;font-weight:800;padding:2px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.3);';
    root.appendChild(label);
  }

  return root;
}

function buildPeerMarkerElement(peer, isSelected = false) {
  const root = document.createElement('div');
  root.title = `${peer.User?.Name || 'Peer'} (${peer.floor_level})`;
  root.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;';

  const avatar = document.createElement('div');
  avatar.style.cssText = `width:28px;height:28px;border-radius:9999px;background:#0A0A0A;border:2px solid #F4D000;box-shadow:${isSelected ? '0 0 0 4px rgba(16,185,129,0.45),' : ''}0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#F4D000;font-weight:800;font-size:10px;position:relative;`;
  avatar.textContent = (peer.User?.Name || 'U').slice(0, 2).toUpperCase();

  const pulse = document.createElement('span');
  pulse.style.cssText =
    'position:absolute;top:-2px;right:-2px;width:8px;height:8px;border-radius:9999px;background:#10b981;border:1.5px solid #ffffff;';
  avatar.appendChild(pulse);
  root.appendChild(avatar);

  if (isSelected) {
    const tag = document.createElement('div');
    tag.style.cssText =
      'margin-top:3px;background:rgba(15,23,42,0.94);border:1px solid rgba(255,255,255,0.2);padding:2px 7px;border-radius:6px;color:#ffffff;font-size:10px;font-weight:700;white-space:nowrap;';
    tag.textContent = peer.User?.Name || 'Campus Peer';
    root.appendChild(tag);
  }
  return root;
}

function buildUserGpsMarkerElement(mode) {
  const root = document.createElement('div');
  root.style.cssText = 'position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;';
  const ring = document.createElement('span');
  ring.style.cssText = `position:absolute;inset:-7px;border-radius:9999px;background:${mode === 'simulated' ? 'rgba(245, 158, 11, 0.32)' : 'rgba(26, 115, 232, 0.32)'};animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;`;
  const dot = document.createElement('span');
  dot.style.cssText = `width:15px;height:15px;border-radius:9999px;background:${mode === 'simulated' ? '#f59e0b' : '#1a73e8'};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);`;
  root.appendChild(ring);
  root.appendChild(dot);
  return root;
}

function formatAge(ts) {
  if (!ts) return 'Live';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  return `${mins}m ago`;
}

function buildCircleGeoJson(lat, lng, radiusMeters, steps = 40) {
  const coords = [];
  const dLat = radiusMeters / 111320;
  const dLng = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * 2 * Math.PI;
    coords.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [coords] } }]
  };
}

function StepIcon({ maneuver = '', step = '', size = 16, className = '' }) {
  const m = String(maneuver).toLowerCase();
  const s = String(step).toLowerCase();
  if (m === 'arrive' || s.includes('arrive')) {
    return <Flag size={size} className={className || 'text-emerald-400 shrink-0'} />;
  }
  if (m.includes('left')) {
    return <CornerUpLeft size={size} className={className || 'text-brand-yellow shrink-0'} />;
  }
  if (m.includes('right')) {
    return <CornerUpRight size={size} className={className || 'text-brand-yellow shrink-0'} />;
  }
  if (m === 'elevator' || m === 'stairs' || s.includes('elevator') || s.includes('stairs') || s.includes('ramp')) {
    return <Building2 size={size} className={className || 'text-brand-yellow shrink-0'} />;
  }
  return <ArrowUp size={size} className={className || 'text-brand-yellow shrink-0'} />;
}

function buildOriginMarkerElement() {
  const el = document.createElement('div');
  el.title = 'Route Origin';
  el.style.cssText =
    'width:22px;height:22px;border-radius:9999px;background:#059669;border:2.5px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:10px;font-weight:900;';
  el.textContent = 'A';
  return el;
}

export const CampusMap = ({ initialQuery = '', targetLocationId = null }) => {
  const { user, ensureFreshToken } = useAuth();
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);
  const [mapStyleMode, setMapStyleMode] = useState('street'); // 'street' (OSM) | 'satellite' (Esri) | 'vector' (OpenFreeMap)
  const [activeTab, setActiveTab] = useState(targetLocationId ? 'directions' : 'search'); // 'search' | 'directions' | 'peers'

  const poiMarkersRef = useRef([]);
  const nodeMarkersRef = useRef([]);
  const originMarkerRef = useRef(null);
  const peerMarkersRef = useRef([]);
  const userMarkerRef = useRef(null);

  const [locations, setLocations] = useState([]);
  const [categories, setCategories] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedFloor, setSelectedFloor] = useState('All');
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeLocation, setActiveLocation] = useState(null);
  const [mobilePanel, setMobilePanel] = useState('map'); // 'map' | 'panel'

  // Live GPS & Simulated Pin state
  const [liveGpsEnabled, setLiveGpsEnabled] = useState(false);
  const [simulatePinMode, setSimulatePinMode] = useState(false);
  const [userPosition, setUserPosition] = useState(null); // { lat, lng, accuracy, mode: 'gps' | 'simulated' }
  const [gpsStatusText, setGpsStatusText] = useState('');
  const watchIdRef = useRef(null);
  const lastLiveEmitRef = useRef(0);
  const lastRouteRecalcRef = useRef({ ts: 0, lat: null, lng: null });

  // Google-Maps-style Live Navigation State
  const [routingMode, setRoutingMode] = useState(false);
  const [routeStartMode, setRouteStartMode] = useState('venue'); // 'venue' | 'live'
  const [routeStartId, setRouteStartId] = useState('');
  const [routeEndId, setRouteEndId] = useState('');
  const [avoidStairs, setAvoidStairs] = useState(false);
  const [activeRoutePath, setActiveRoutePath] = useState(null); // [[lat, lng], ...]
  const [routeNodes, setRouteNodes] = useState([]);
  const [routeDetails, setRouteDetails] = useState(null);
  const [routeError, setRouteError] = useState('');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [isSimulatingWalk, setIsSimulatingWalk] = useState(false);

  // Real-time P2P Peer Radar State
  const canUsePeerRadar = Boolean(user && user.role !== 'Visitor');
  const [showPeerRadar, setShowPeerRadar] = useState(true);
  const [showP2PModal, setShowP2PModal] = useState(false);
  const [p2pDuration, setP2pDuration] = useState(15);
  const [p2pFloor, setP2pFloor] = useState('Ground Floor');
  const [p2pActivity, setP2pActivity] = useState('Studying on campus');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [beaconError, setBeaconError] = useState('');
  const [peerFriends, setPeerFriends] = useState([]);
  const [selectedPeer, setSelectedPeer] = useState(null);
  const socketRef = useRef(null);

  const visiblePeers = useMemo(
    () => (canUsePeerRadar ? peerFriends : []),
    [canUsePeerRadar, peerFriends]
  );

  // Calculate route using either live coords or selected origin venue
  const calculateRoute = useCallback(async ({ startMode, startId, livePos, endId, stairFree, fitMap = true }) => {
    if (!endId) return;
    setRouteError('');
    setIsSimulatingWalk(false);
    try {
      const params = new URLSearchParams({
        toLocationId: String(endId),
        avoidStairs: String(Boolean(stairFree))
      });

      if (startMode === 'live' && livePos) {
        params.set('fromLat', String(livePos.lat));
        params.set('fromLng', String(livePos.lng));
      } else if (startId) {
        params.set('fromLocationId', String(startId));
      } else {
        return;
      }

      const res = await fetch(`${API_BASE}/api/locations/route?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setRouteError(data.error || 'Could not compute campus route.');
        setActiveRoutePath(null);
        setRouteNodes([]);
        setRouteDetails(null);
        return;
      }
      const coords = data.coordinates || null;
      setActiveRoutePath(coords);
      setRouteNodes(data.nodes || []);
      setActiveStepIdx(0);
      setRouteDetails({
        from: data.from,
        to: data.to,
        distance: data.distance,
        duration: data.duration,
        hasStairs: data.hasStairs,
        steps: data.steps || [],
        stepDetails: data.stepDetails || (data.steps || []).map((text, index) => ({ index, text, maneuver: 'straight', distanceMeters: 0 }))
      });

      if (fitMap && mapRef.current && coords && coords.length >= 2) {
        const bounds = new LngLatBounds();
        for (const [lat, lng] of coords) bounds.extend([lng, lat]);
        mapRef.current.fitBounds(bounds, { padding: 80, maxZoom: 18.5, duration: 750 });
      }
    } catch {
      setRouteError('Network error calculating campus route.');
    }
  }, []);

  // Load campus locations, categories, and approved upcoming events
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [locRes, catRes, evtRes] = await Promise.all([
          fetch(`${API_BASE}/api/locations`),
          fetch(`${API_BASE}/api/locations/categories`),
          fetch(`${API_BASE}/api/events`)
        ]);

        const locs = locRes.ok ? await locRes.json() : [];
        const cats = catRes.ok ? await catRes.json() : [];
        const evts = evtRes.ok ? await evtRes.json() : [];
        if (cancelled) return;

        setLocations(locs);
        setCategories(cats);
        setUpcomingEvents(
          evts.filter((e) => new Date(e.End_datetime).getTime() > Date.now())
        );

        if (targetLocationId && locs.length > 0) {
          const target = locs.find((l) => String(l.Location_id) === String(targetLocationId));
          if (target) {
            setActiveLocation(target);
            const mainGate =
              locs.find((l) => l.Name.toLowerCase().includes('gate')) ||
              locs.find((l) => String(l.Location_id) !== String(target.Location_id)) ||
              target;
            setRoutingMode(true);
            setActiveTab('directions');
            setRouteStartMode('venue');
            setRouteStartId(String(mainGate.Location_id));
            setRouteEndId(String(target.Location_id));
            calculateRoute({
              startMode: 'venue',
              startId: String(mainGate.Location_id),
              endId: String(target.Location_id),
              stairFree: false
            });
          }
        }
      } catch (err) {
        console.error('Failed to load map data:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetLocationId, calculateRoute]);

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: OSM_STREET_STYLE,
      center: [AU_CENTER.lng, AU_CENTER.lat],
      zoom: 17.5,
      pitch: 0,
      bearing: 0,
      minZoom: 14,
      maxZoom: 20,
      attributionControl: true
    });

    map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');

    const ensureCustomLayers = () => {
      if (!map.getSource('au-boundary')) {
        const ring = [...AU_BOUNDARY_LATLNG.map(([lat, lng]) => [lng, lat]), [AU_BOUNDARY_LATLNG[0][1], AU_BOUNDARY_LATLNG[0][0]]];
        map.addSource('au-boundary', {
          type: 'geojson',
          data: {
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [ring] }
          }
        });
        map.addLayer({
          id: 'au-boundary-fill',
          type: 'fill',
          source: 'au-boundary',
          paint: { 'fill-color': '#F4D000', 'fill-opacity': 0.08 }
        });
        map.addLayer({
          id: 'au-boundary-line',
          type: 'line',
          source: 'au-boundary',
          paint: { 'line-color': '#ca8a04', 'line-width': 2.5, 'line-dasharray': [3, 2] }
        });
      }

      if (!map.getSource('user-accuracy')) {
        map.addSource('user-accuracy', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });
        map.addLayer({
          id: 'user-accuracy-fill',
          type: 'fill',
          source: 'user-accuracy',
          paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.14 }
        });
        map.addLayer({
          id: 'user-accuracy-line',
          type: 'line',
          source: 'user-accuracy',
          paint: { 'line-color': '#1a73e8', 'line-width': 1.2, 'line-opacity': 0.5 }
        });
      }

      if (!map.getSource('route-path')) {
        map.addSource('route-path', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });
        map.addLayer({
          id: 'route-path-shadow',
          type: 'line',
          source: 'route-path',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#0f172a', 'line-width': 12, 'line-opacity': 0.18 }
        });
        map.addLayer({
          id: 'route-path-casing',
          type: 'line',
          source: 'route-path',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.96 }
        });
        map.addLayer({
          id: 'route-path-line',
          type: 'line',
          source: 'route-path',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#1a73e8', 'line-width': 5.5 }
        });
      }

      if (!map.getSource('route-active-segment')) {
        map.addSource('route-active-segment', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });
        map.addLayer({
          id: 'route-active-segment-line',
          type: 'line',
          source: 'route-active-segment',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#F4D000', 'line-width': 6.5 }
        });
      }
    };

    map.on('style.load', () => {
      ensureCustomLayers();
      setStyleRevision((r) => r + 1);
      setMapReady(true);
    });

    mapRef.current = map;
    setMapReady(true);

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  const handleSelectMapStyle = (mode) => {
    const map = mapRef.current;
    if (!map || mode === mapStyleMode) return;
    setMapStyleMode(mode);
    map.setStyle(getStyleSpec(mode));
    map.easeTo({ pitch: mode === 'vector' ? 35 : 0, duration: 500 });
  };

  // Google-Maps-style "Simulate Walk" preview along route waypoints
  useEffect(() => {
    if (!isSimulatingWalk || !activeRoutePath || activeRoutePath.length < 2) return;

    let pointIdx = 0;
    const stepCount = routeDetails?.steps?.length || 1;
    const timer = setInterval(() => {
      if (pointIdx >= activeRoutePath.length) {
        setIsSimulatingWalk(false);
        setActiveStepIdx(Math.max(0, stepCount - 1));
        setGpsStatusText('Arrived at destination!');
        clearInterval(timer);
        return;
      }
      const [lat, lng] = activeRoutePath[pointIdx];
      setUserPosition({ lat, lng, accuracy: 5, mode: 'simulated' });
      const mappedStep = Math.min(
        stepCount - 1,
        Math.floor((pointIdx / Math.max(1, activeRoutePath.length - 1)) * (stepCount - 1))
      );
      setActiveStepIdx(mappedStep);
      mapRef.current?.easeTo({ center: [lng, lat], zoom: 18.4, duration: 750 });
      pointIdx += 1;
    }, 1100);

    return () => clearInterval(timer);
  }, [isSimulatingWalk, activeRoutePath, routeDetails?.steps?.length]);

  // Fly to activeLocation when selected
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeLocation) return;
    map.flyTo({
      center: [Number(activeLocation.Longitude), Number(activeLocation.Latitude)],
      zoom: 18,
      duration: 800
    });
  }, [activeLocation]);

  // Map click handler for "Drop Simulated Campus Pin" mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const handleMapClick = (e) => {
      if (!simulatePinMode) return;
      const lat = Number(e.lngLat.lat.toFixed(6));
      const lng = Number(e.lngLat.lng.toFixed(6));
      if (!isInsideAuBounds(lat, lng)) {
        setGpsStatusText('Click inside the highlighted Ahmedabad University boundary to place your pin.');
        return;
      }
      setUserPosition({ lat, lng, accuracy: 8, mode: 'simulated' });
      setGpsStatusText('Simulated campus pin active — live routing & beacon follow this pin.');
    };

    map.on('click', handleMapClick);
    map.getCanvas().style.cursor = simulatePinMode ? 'crosshair' : '';
    return () => {
      map.off('click', handleMapClick);
      if (map.getCanvas()) map.getCanvas().style.cursor = '';
    };
  }, [simulatePinMode, mapReady]);

  // Real-time browser geolocation.watchPosition
  useEffect(() => {
    if (!liveGpsEnabled || !('geolocation' in navigator)) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 15);
        if (isInsideAuBounds(lat, lng)) {
          setUserPosition({ lat, lng, accuracy: acc, mode: 'gps' });
          setGpsStatusText(`Live GPS active (±${acc}m)`);
        } else {
          setUserPosition({ ...AU_MAIN_GATE_FALLBACK, accuracy: 20, mode: 'simulated' });
          setGpsStatusText('Outside AU campus — anchored to Main Gate (use Simulate Pin or Simulate Walk to test).');
        }
      },
      () => {
        setGpsStatusText('Location permission denied — use Simulate Pin or select an origin venue.');
        setLiveGpsEnabled(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [liveGpsEnabled]);

  // Stream live movement over Socket.io + dynamically refresh live route when moving
  useEffect(() => {
    if (!userPosition) return;

    if (canUsePeerRadar && isBroadcasting && socketRef.current?.connected) {
      const now = Date.now();
      if (now - lastLiveEmitRef.current >= 4000) {
        lastLiveEmitRef.current = now;
        socketRef.current.emit('shareLocation', {
          Latitude: userPosition.lat,
          Longitude: userPosition.lng,
          floor_level: p2pFloor,
          status_activity: p2pActivity
        });
      }
    }

    if (routingMode && routeStartMode === 'live' && routeEndId && !isSimulatingWalk) {
      const prev = lastRouteRecalcRef.current;
      const movedMeters =
        prev.lat !== null ? haversineMeters(prev.lat, prev.lng, userPosition.lat, userPosition.lng) : Infinity;
      if (Date.now() - prev.ts >= 4000 && movedMeters >= 8) {
        lastRouteRecalcRef.current = { ts: Date.now(), lat: userPosition.lat, lng: userPosition.lng };
        calculateRoute({
          startMode: 'live',
          livePos: userPosition,
          endId: routeEndId,
          stairFree: avoidStairs,
          fitMap: false
        });
      }
    }
  }, [
    userPosition,
    canUsePeerRadar,
    isBroadcasting,
    p2pFloor,
    p2pActivity,
    routingMode,
    routeStartMode,
    routeEndId,
    avoidStairs,
    isSimulatingWalk,
    calculateRoute
  ]);

  // Fetch active peers and connect Socket.io for campus members ONLY
  useEffect(() => {
    if (!canUsePeerRadar) return;

    const loadPeers = async () => {
      try {
        const res = await apiFetch('/api/p2p/active');
        if (res.ok) {
          const peers = await res.json();
          setPeerFriends(peers);
          setIsBroadcasting(peers.some((p) => p.User_id === user.id));
        }
      } catch (err) {
        console.error('Failed to load peers:', err);
      }
    };
    loadPeers();

    const socket = io(API_BASE, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      auth: async (cb) => {
        const freshToken = await ensureFreshToken();
        cb({ token: freshToken || '' });
      }
    });
    socketRef.current = socket;

    socket.on('peerLocationUpdate', (peer) => {
      setPeerFriends((prev) => [peer, ...prev.filter((p) => p.User_id !== peer.User_id)]);
      if (peer.User_id === user.id) setIsBroadcasting(true);
    });
    socket.on('peerLocationStopped', ({ User_id }) => {
      setPeerFriends((prev) => prev.filter((p) => p.User_id !== User_id));
      if (User_id === user.id) setIsBroadcasting(false);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [canUsePeerRadar, user?.id, ensureFreshToken]);

  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      const matchesSearch =
        !searchQuery ||
        loc.Name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        loc.Building_name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory =
        selectedCategory === 'All' || loc.LocationCategory?.Category_name === selectedCategory;
      const matchesFloor =
        selectedFloor === 'All' || loc.Floor_level.includes(selectedFloor);
      return matchesSearch && matchesCategory && matchesFloor;
    });
  }, [locations, searchQuery, selectedCategory, selectedFloor]);

  // Sync POI markers onto MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    for (const m of poiMarkersRef.current) m.remove();
    poiMarkersRef.current = [];

    for (const loc of filteredLocations) {
      const isSelected = activeLocation?.Location_id === loc.Location_id;
      const isRouteDest = routingMode && String(loc.Location_id) === String(routeEndId);
      const visual = getCategoryVisual(loc.LocationCategory?.Category_name, loc.Name);
      const el = buildSvgTeardropMarker(visual, loc.Name, isSelected, isRouteDest);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setSelectedPeer(null);
        setActiveLocation(loc);
      });

      const marker = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([Number(loc.Longitude), Number(loc.Latitude)])
        .addTo(map);
      poiMarkersRef.current.push(marker);
    }
  }, [filteredLocations, activeLocation, routingMode, routeEndId, mapReady]);

  // Sync route polyline & node waypoints onto MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const src = map.getSource('route-path');
    if (src) {
      if (activeRoutePath && activeRoutePath.length >= 2) {
        src.setData({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: activeRoutePath.map(([lat, lng]) => [lng, lat])
          }
        });
      } else {
        src.setData({ type: 'FeatureCollection', features: [] });
      }
    }

    for (const m of nodeMarkersRef.current) m.remove();
    nodeMarkersRef.current = [];
    if (originMarkerRef.current) {
      originMarkerRef.current.remove();
      originMarkerRef.current = null;
    }

    if (activeRoutePath && activeRoutePath.length >= 2) {
      const [startLat, startLng] = activeRoutePath[0];
      originMarkerRef.current = new Marker({ element: buildOriginMarkerElement() })
        .setLngLat([startLng, startLat])
        .addTo(map);
    }

    for (let i = 0; i < routeNodes.length; i += 1) {
      const n = routeNodes[i];
      const el = document.createElement('div');
      el.title = `${n.Node_name} (${n.Floor_level})`;
      el.style.cssText =
        'width:10px;height:10px;border-radius:9999px;background:#ffffff;border:2.5px solid #1a73e8;box-shadow:0 1px 4px rgba(0,0,0,0.3);cursor:pointer;';
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setActiveStepIdx(Math.min(i + 1, Math.max(0, (routeDetails?.steps?.length || 1) - 1)));
      });
      const m = new Marker({ element: el })
        .setLngLat([Number(n.Longitude), Number(n.Latitude)])
        .addTo(map);
      nodeMarkersRef.current.push(m);
    }
  }, [activeRoutePath, routeNodes, routeDetails?.steps?.length, mapReady, styleRevision]);

  // Highlight active turn-by-turn segment on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const segSrc = map.getSource('route-active-segment');
    if (!segSrc) return;

    const activeDetail = routeDetails?.stepDetails?.[activeStepIdx];
    const seg = activeDetail?.segmentCoords;
    if (routingMode && Array.isArray(seg) && seg.length >= 2) {
      segSrc.setData({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: seg.map(([lat, lng]) => [lng, lat])
        }
      });
    } else {
      segSrc.setData({ type: 'FeatureCollection', features: [] });
    }
  }, [routingMode, routeDetails, activeStepIdx, mapReady, styleRevision]);

  // Sync User Live GPS / Simulated Pin marker + accuracy ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    const accSrc = map.getSource('user-accuracy');

    if (!userPosition) {
      if (accSrc) accSrc.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    if (accSrc) {
      accSrc.setData(buildCircleGeoJson(userPosition.lat, userPosition.lng, userPosition.accuracy || 15));
    }
    const el = buildUserGpsMarkerElement(userPosition.mode);
    userMarkerRef.current = new Marker({ element: el })
      .setLngLat([userPosition.lng, userPosition.lat])
      .addTo(map);
  }, [userPosition, mapReady, styleRevision]);

  // Sync Peer Radar markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    for (const m of peerMarkersRef.current) m.remove();
    peerMarkersRef.current = [];

    if (!canUsePeerRadar || !showPeerRadar) return;

    for (const peer of visiblePeers) {
      const isSel = selectedPeer?.User_id === peer.User_id;
      const el = buildPeerMarkerElement(peer, isSel);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setActiveLocation(null);
        setSelectedPeer(peer);
        map.flyTo({ center: [Number(peer.Longitude), Number(peer.Latitude)], zoom: 18, duration: 700 });
      });
      const marker = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([Number(peer.Longitude), Number(peer.Latitude)])
        .addTo(map);
      peerMarkersRef.current.push(marker);
    }
  }, [canUsePeerRadar, showPeerRadar, visiblePeers, selectedPeer, mapReady]);

  const handleNavigateToLocation = (loc) => {
    setRoutingMode(true);
    setActiveTab('directions');
    setMobilePanel('panel');
    setRouteEndId(String(loc.Location_id));

    if (userPosition) {
      setRouteStartMode('live');
      calculateRoute({
        startMode: 'live',
        livePos: userPosition,
        endId: String(loc.Location_id),
        stairFree: avoidStairs
      });
    } else {
      const fallbackStart =
        locations.find((l) => l.Name.toLowerCase().includes('gate')) ||
        locations.find((l) => l.Location_id !== loc.Location_id) ||
        loc;
      setRouteStartMode('venue');
      setRouteStartId(String(fallbackStart.Location_id));
      calculateRoute({
        startMode: 'venue',
        startId: String(fallbackStart.Location_id),
        endId: String(loc.Location_id),
        stairFree: avoidStairs
      });
    }
  };

  const handleSwapRoute = () => {
    if (routeStartMode === 'live' || !routeStartId || !routeEndId) return;
    const prevStart = routeStartId;
    const prevEnd = routeEndId;
    setRouteStartId(prevEnd);
    setRouteEndId(prevStart);
    calculateRoute({
      startMode: 'venue',
      startId: prevEnd,
      endId: prevStart,
      stairFree: avoidStairs
    });
  };

  const handleFocusStep = (idx) => {
    setActiveStepIdx(idx);
    if (!mapRef.current) return;
    const detailCoord = routeDetails?.stepDetails?.[idx]?.coordinate;
    if (Array.isArray(detailCoord) && detailCoord.length === 2) {
      mapRef.current.flyTo({ center: [detailCoord[1], detailCoord[0]], zoom: 18.4, duration: 600 });
      return;
    }
    if (!activeRoutePath || activeRoutePath.length === 0) return;
    const stepTotal = Math.max(1, (routeDetails?.steps?.length || 1) - 1);
    const coordIdx = Math.min(
      activeRoutePath.length - 1,
      Math.round((idx / stepTotal) * (activeRoutePath.length - 1))
    );
    const [lat, lng] = activeRoutePath[coordIdx];
    mapRef.current.flyTo({ center: [lng, lat], zoom: 18.4, duration: 600 });
  };

  const handleNavigateToPeer = (peer) => {
    if (locations.length === 0) return;
    let nearest = locations[0];
    let bestDist = Infinity;
    for (const loc of locations) {
      const d = haversineMeters(Number(peer.Latitude), Number(peer.Longitude), Number(loc.Latitude), Number(loc.Longitude));
      if (d < bestDist) {
        bestDist = d;
        nearest = loc;
      }
    }
    handleNavigateToLocation(nearest);
    setSelectedPeer(null);
  };

  const handleStartBeacon = async () => {
    if (!canUsePeerRadar) return;
    setBeaconError('');

    const submitPosition = async (lat, lng) => {
      try {
        const res = await apiFetch('/api/p2p/start', {
          method: 'POST',
          body: JSON.stringify({
            Latitude: lat,
            Longitude: lng,
            floor_level: p2pFloor,
            status_activity: p2pActivity,
            Duration_min: p2pDuration
          })
        });
        const data = await res.json();
        if (res.ok) {
          setIsBroadcasting(true);
          setShowP2PModal(false);
          setUserPosition((prev) => prev || { lat, lng, accuracy: 15, mode: 'simulated' });
        } else {
          setBeaconError(data.error || 'Could not start live beacon.');
        }
      } catch {
        setBeaconError('Network error starting Peer Radar beacon.');
      }
    };

    if (userPosition && isInsideAuBounds(userPosition.lat, userPosition.lng)) {
      await submitPosition(userPosition.lat, userPosition.lng);
      return;
    }

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (isInsideAuBounds(pos.coords.latitude, pos.coords.longitude)) {
            setLiveGpsEnabled(true);
            submitPosition(pos.coords.latitude, pos.coords.longitude);
          } else {
            submitPosition(AU_CENTER.lat, AU_CENTER.lng);
          }
        },
        () => submitPosition(AU_CENTER.lat, AU_CENTER.lng),
        { timeout: 3000 }
      );
    } else {
      await submitPosition(AU_CENTER.lat, AU_CENTER.lng);
    }
  };

  const handleStopBeacon = async () => {
    try {
      const res = await apiFetch('/api/p2p/stop', { method: 'POST' });
      if (res.ok) {
        setIsBroadcasting(false);
        setShowP2PModal(false);
      }
    } catch (err) {
      console.error('Failed to stop beacon:', err);
    }
  };

  const activeVenueEvents = useMemo(() => {
    if (!activeLocation) return [];
    return upcomingEvents.filter(
      (e) => Number(e.Location_id) === Number(activeLocation.Location_id)
    );
  }, [activeLocation, upcomingEvents]);

  const currentStepDetail = routeDetails?.stepDetails?.[activeStepIdx];
  const currentStepText = currentStepDetail?.text || routeDetails?.steps?.[activeStepIdx] || '';
  const currentStepManeuver = currentStepDetail?.maneuver || '';

  const openDirectionsTab = () => {
    setActiveTab('directions');
    setRoutingMode(true);
    if (!routeEndId && locations.length >= 2) {
      const start = locations.find((l) => l.Name.toLowerCase().includes('gate')) || locations[0];
      const end = activeLocation && activeLocation.Location_id !== start.Location_id
        ? activeLocation
        : locations.find((l) => l.Location_id !== start.Location_id) || locations[1];
      const startMode = userPosition ? 'live' : 'venue';
      setRouteStartMode(startMode);
      setRouteStartId(String(start.Location_id));
      setRouteEndId(String(end.Location_id));
      calculateRoute({
        startMode,
        startId: String(start.Location_id),
        livePos: userPosition,
        endId: String(end.Location_id),
        stairFree: avoidStairs
      });
    }
  };

  return (
    <div className="relative w-full h-full flex flex-col md:flex-row overflow-hidden bg-slate-50">
      {/* Clean Tabbed Sidebar Drawer */}
      <div className={`${mobilePanel === 'panel' ? 'flex h-full' : 'hidden md:flex md:h-full'} relative w-full md:w-96 lg:w-[410px] bg-white/95 backdrop-blur-xl border-r border-brand-gray-light flex-col z-20 shadow-xl shrink-0 overflow-hidden`}>
        <div className="relative z-10 flex flex-col h-full overflow-hidden">
          {/* Header + Clean 3-Tab Switcher (Search | Directions | Peers) */}
          <div className="p-4 border-b border-brand-gray-light/70 space-y-3 bg-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-brand-yellow flex items-center justify-center text-brand-black shadow-xs font-bold">
                  <Compass size={16} />
                </div>
                <div>
                  <h2 className="font-bold text-base text-brand-black tracking-tight leading-none">
                    Campus Wayfinder
                  </h2>
                  <span className="text-[10px] text-brand-gray font-semibold tracking-wide">Ahmedabad University</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-off-white border border-brand-gray-light text-brand-gray-dark text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{locations.length} Venues</span>
              </div>
            </div>

            <div className="p-1 rounded-xl bg-brand-off-white border border-brand-gray-light grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'search'
                    ? 'bg-brand-black text-white shadow-xs'
                    : 'text-brand-gray hover:text-brand-black'
                }`}
              >
                <Search size={13} />
                <span>Search</span>
              </button>
              <button
                type="button"
                onClick={openDirectionsTab}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'directions'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-brand-gray hover:text-brand-black'
                }`}
              >
                <Navigation size={13} />
                <span>Directions</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('peers')}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'peers'
                    ? 'bg-brand-black text-white shadow-xs'
                    : 'text-brand-gray hover:text-brand-black'
                }`}
              >
                {canUsePeerRadar ? (
                  <Radio size={13} className={activeTab === 'peers' ? 'text-brand-yellow' : 'text-emerald-600'} />
                ) : (
                  <Lock size={12} />
                )}
                <span>{canUsePeerRadar ? `Peers (${visiblePeers.length})` : 'Peers'}</span>
              </button>
            </div>
          </div>

          {/* TAB 1: SEARCH CAMPUS MAP */}
          {activeTab === 'search' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-4 border-b border-brand-gray-light/60 space-y-3 bg-white/80">
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search building, school, lab, gate..."
                    className="input-dbtm pl-9 pr-8 py-2.5 text-xs rounded-xl bg-brand-off-white border border-brand-gray-light text-brand-black focus:bg-white"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-gray hover:text-brand-black cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px] no-scrollbar">
                  <button
                    onClick={() => setSelectedCategory('All')}
                    className={`px-3 py-1 rounded-full whitespace-nowrap text-xs font-semibold transition-all cursor-pointer ${
                      selectedCategory === 'All'
                        ? 'bg-brand-black text-white shadow-xs'
                        : 'bg-white text-brand-gray border border-brand-gray-light hover:border-brand-black hover:text-brand-black'
                    }`}
                  >
                    All
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.Category_id}
                      onClick={() => setSelectedCategory(cat.Category_name)}
                      className={`px-3 py-1 rounded-full whitespace-nowrap text-xs font-semibold transition-all cursor-pointer ${
                        selectedCategory === cat.Category_name
                          ? 'bg-brand-black text-white shadow-xs'
                          : 'bg-white text-brand-gray border border-brand-gray-light hover:border-brand-black hover:text-brand-black'
                      }`}
                    >
                      {cat.Category_name.split('&')[0].trim()}
                    </button>
                  ))}
                </div>

                <div className="p-1 rounded-xl bg-brand-off-white border border-brand-gray-light flex items-center gap-1 w-full">
                  {[
                    { id: 'All', label: 'All Floors' },
                    { id: 'Ground', label: 'Ground' },
                    { id: '1st', label: '1st' },
                    { id: '2nd', label: '2nd' },
                    { id: '3rd', label: '3rd' }
                  ].map(({ id, label }) => (
                    <button
                      key={id}
                      onClick={() => setSelectedFloor(id)}
                      className={`flex-1 py-1 text-center text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                        selectedFloor === id
                          ? 'bg-brand-black text-white shadow-xs'
                          : 'text-brand-gray hover:text-brand-black hover:bg-white/60'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {filteredLocations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-brand-gray space-y-2">
                    <p className="font-semibold text-brand-black">No matching campus venues</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                        setSelectedFloor('All');
                      }}
                      className="text-blue-600 font-bold hover:underline cursor-pointer"
                    >
                      Reset search &amp; filters
                    </button>
                  </div>
                ) : (
                  filteredLocations.map((loc) => {
                    const isSelected = activeLocation?.Location_id === loc.Location_id;
                    const visual = getCategoryVisual(loc.LocationCategory?.Category_name, loc.Name);
                    const distFromUser = userPosition
                      ? Math.round(haversineMeters(userPosition.lat, userPosition.lng, Number(loc.Latitude), Number(loc.Longitude)))
                      : null;
                    return (
                      <div
                        key={loc.Location_id}
                        onClick={() => {
                          setSelectedPeer(null);
                          setActiveLocation(loc);
                          setMobilePanel('map');
                        }}
                        className={`p-3.5 rounded-2xl cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-white border-2 border-brand-black shadow-card'
                            : 'bg-white hover:border-brand-black/40 border border-brand-gray-light shadow-xs'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                              style={{ backgroundColor: visual.color }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-brand-black leading-tight">{loc.Name}</div>
                              <div className="text-[11px] text-brand-gray mt-0.5 truncate font-medium">
                                {loc.Building_name} • {loc.Floor_level}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            title="Directions to this venue"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setActiveLocation(loc);
                              handleNavigateToLocation(loc);
                            }}
                            className="p-2 rounded-full bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white transition-colors shrink-0 cursor-pointer"
                          >
                            <Navigation size={13} />
                          </button>
                        </div>
                        {distFromUser !== null && (
                          <div className="text-[10px] font-bold text-blue-700 mt-1.5 pl-5">{distFromUser}m from your pin</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: DIRECTIONS & TURN-BY-TURN NAVIGATION */}
          {activeTab === 'directions' && (
            <div className="flex-1 flex flex-col overflow-hidden bg-white">
              <div className="p-4 border-b border-brand-gray-light space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider text-brand-gray">
                    Route Planner
                  </span>
                  <div className="flex items-center gap-2">
                    {routeStartMode === 'venue' && routeStartId && routeEndId && (
                      <button
                        type="button"
                        onClick={handleSwapRoute}
                        title="Swap origin and destination"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-off-white hover:bg-slate-200 text-brand-black text-[11px] font-bold cursor-pointer"
                      >
                        <ArrowUpDown size={12} /> Swap
                      </button>
                    )}
                    {routeDetails && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSimulatingWalk(false);
                          setRoutingMode(false);
                          setActiveRoutePath(null);
                          setRouteNodes([]);
                          setRouteDetails(null);
                          setRouteError('');
                        }}
                        className="text-[11px] font-bold text-brand-gray hover:text-red-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-brand-gray-dark flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] font-black inline-flex items-center justify-center">A</span>
                        Starting Point
                      </label>
                      {userPosition && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextMode = routeStartMode === 'live' ? 'venue' : 'live';
                            setRouteStartMode(nextMode);
                            setRoutingMode(true);
                            if (routeEndId) {
                              calculateRoute({
                                startMode: nextMode,
                                startId: routeStartId,
                                livePos: userPosition,
                                endId: routeEndId,
                                stairFree: avoidStairs
                              });
                            }
                          }}
                          className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          {routeStartMode === 'live' ? 'Choose Venue Instead' : 'Use My Live Pin'}
                        </button>
                      )}
                    </div>

                    {routeStartMode === 'live' && userPosition ? (
                      <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <Crosshair size={13} className="text-blue-600" />
                          {userPosition.mode === 'simulated' ? 'Simulated Campus Pin' : 'Your Live GPS Position'}
                        </span>
                        <span className="text-[10px] font-mono">±{userPosition.accuracy}m</span>
                      </div>
                    ) : (
                      <select
                        value={routeStartId}
                        onChange={(e) => {
                          setRoutingMode(true);
                          setRouteStartMode('venue');
                          setRouteStartId(e.target.value);
                          if (routeEndId) {
                            calculateRoute({
                              startMode: 'venue',
                              startId: e.target.value,
                              endId: routeEndId,
                              stairFree: avoidStairs
                            });
                          }
                        }}
                        className="w-full text-xs p-2.5 rounded-xl bg-brand-off-white border border-brand-gray-light text-brand-black"
                      >
                        <option value="">Select origin venue...</option>
                        {locations.map((loc) => (
                          <option key={loc.Location_id} value={loc.Location_id}>
                            {loc.Name} ({loc.Building_name})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-brand-gray-dark flex items-center gap-1.5 mb-1">
                      <span className="w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-black inline-flex items-center justify-center">B</span>
                      Destination
                    </label>
                    <select
                      value={routeEndId}
                      onChange={(e) => {
                        setRoutingMode(true);
                        setRouteEndId(e.target.value);
                        calculateRoute({
                          startMode: routeStartMode,
                          startId: routeStartId,
                          livePos: userPosition,
                          endId: e.target.value,
                          stairFree: avoidStairs
                        });
                      }}
                      className="w-full text-xs p-2.5 rounded-xl bg-brand-off-white border border-brand-gray-light text-brand-black"
                    >
                      <option value="">Select destination venue...</option>
                      {locations.map((loc) => (
                        <option key={loc.Location_id} value={loc.Location_id}>
                          {loc.Name} ({loc.Building_name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAvoidStairs(false);
                        if (routeEndId) {
                          calculateRoute({
                            startMode: routeStartMode,
                            startId: routeStartId,
                            livePos: userPosition,
                            endId: routeEndId,
                            stairFree: false
                          });
                        }
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        !avoidStairs
                          ? 'bg-brand-black text-white border-brand-black'
                          : 'bg-white text-brand-gray border-brand-gray-light hover:text-brand-black'
                      }`}
                    >
                      Fastest Walk
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAvoidStairs(true);
                        if (routeEndId) {
                          calculateRoute({
                            startMode: routeStartMode,
                            startId: routeStartId,
                            livePos: userPosition,
                            endId: routeEndId,
                            stairFree: true
                          });
                        }
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        avoidStairs
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-brand-gray border-brand-gray-light hover:text-brand-black'
                      }`}
                    >
                      Accessible (No Stairs)
                    </button>
                  </div>
                </div>

                {routeError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold flex items-start gap-1.5">
                    <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                    <span>{routeError}</span>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {routeDetails ? (
                  <>
                    <div className="p-3.5 rounded-2xl bg-brand-off-white border border-brand-gray-light flex items-center justify-between gap-2">
                      <div>
                        <div className="text-base font-extrabold text-brand-black leading-tight">
                          {routeDetails.duration} min <span className="text-xs font-semibold text-brand-gray">({routeDetails.distance} m)</span>
                        </div>
                        <div className="text-[11px] text-brand-gray font-medium">
                          {routeDetails.hasStairs ? 'Includes stairs' : 'Stair-free accessible walkway'}
                        </div>
                      </div>
                      {activeRoutePath && activeRoutePath.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobilePanel('map');
                            setIsSimulatingWalk((prev) => !prev);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${
                            isSimulatingWalk ? 'bg-red-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                        >
                          {isSimulatingWalk ? <Square size={11} /> : <Play size={11} />}
                          {isSimulatingWalk ? 'Stop Walk' : 'Simulate Walk'}
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {(routeDetails.stepDetails || []).map((stepObj, idx) => {
                        const isActive = activeStepIdx === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleFocusStep(idx)}
                            className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                              isActive
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                : 'bg-white text-brand-black border-brand-gray-light hover:border-brand-black/40'
                            }`}
                          >
                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isActive ? 'bg-white/20' : 'bg-brand-off-white'
                            }`}>
                              <StepIcon
                                maneuver={stepObj.maneuver}
                                step={stepObj.text}
                                size={14}
                                className={isActive ? 'text-white' : 'text-brand-black'}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold leading-snug">{stepObj.text}</div>
                              {stepObj.distanceMeters > 0 && (
                                <div className={`text-[10px] mt-0.5 font-mono ${isActive ? 'text-blue-100' : 'text-brand-gray'}`}>
                                  {stepObj.distanceMeters} m • {stepObj.floorLevel}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="p-8 text-center text-xs text-brand-gray space-y-2">
                    <Navigation size={24} className="mx-auto text-blue-600" />
                    <p className="font-semibold text-brand-black">Pick a starting point and destination</p>
                    <p>You can route from your Live GPS, a Simulated Campus Pin, or any Ahmedabad University building.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PEER RADAR */}
          {activeTab === 'peers' && (
            <div className="flex-1 flex flex-col overflow-hidden bg-white">
              {canUsePeerRadar ? (
                <>
                  <div className="p-4 border-b border-brand-gray-light space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-black cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showPeerRadar}
                          onChange={(e) => setShowPeerRadar(e.target.checked)}
                        />
                        <span>Show peers on map</span>
                      </label>
                      <button
                        onClick={() => {
                          setBeaconError('');
                          setShowP2PModal(true);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer shadow-xs transition-colors ${
                          isBroadcasting
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-brand-black hover:bg-gray-800 text-white'
                        }`}
                      >
                        <Radio size={12} className="text-brand-yellow animate-pulse" />
                        <span>{isBroadcasting ? 'Beacon Active' : 'Share Live GPS'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {visiblePeers.length === 0 ? (
                      <div className="p-8 text-center text-xs text-brand-gray space-y-2">
                        <Radio size={24} className="mx-auto text-emerald-600" />
                        <p className="font-semibold text-brand-black">No active peer beacons right now</p>
                        <p>Start your own time-bound beacon above so classmates can find you on campus.</p>
                      </div>
                    ) : (
                      visiblePeers.map((peer) => {
                        const dist = userPosition
                          ? `${Math.round(haversineMeters(userPosition.lat, userPosition.lng, Number(peer.Latitude), Number(peer.Longitude)))}m away`
                          : peer.floor_level;
                        return (
                          <div
                            key={`peer-tab-${peer.User_id}`}
                            onClick={() => {
                              setActiveLocation(null);
                              setSelectedPeer(peer);
                              setMobilePanel('map');
                              mapRef.current?.flyTo({
                                center: [Number(peer.Longitude), Number(peer.Latitude)],
                                zoom: 18.2,
                                duration: 700
                              });
                            }}
                            className="p-3.5 rounded-2xl bg-white border border-brand-gray-light hover:border-brand-black/50 shadow-xs cursor-pointer space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-brand-black flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                  <span>{peer.User?.Name}</span>
                                </div>
                                <div className="text-[11px] text-brand-gray mt-0.5">
                                  {peer.User?.Role?.Role_name || 'Student'} • {dist} • {formatAge(peer.last_ping_time)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  handleNavigateToPeer(peer);
                                }}
                                className="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white text-[11px] font-bold cursor-pointer"
                              >
                                Walk
                              </button>
                            </div>
                            {peer.status_activity && (
                              <p className="text-[11px] text-slate-600 italic">&ldquo;{peer.status_activity}&rdquo;</p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                <div className="p-8 text-center space-y-3 my-auto">
                  <div className="w-12 h-12 rounded-full bg-brand-off-white border border-brand-gray-light mx-auto flex items-center justify-center text-brand-black">
                    <Lock size={18} />
                  </div>
                  <h3 className="font-bold text-sm text-brand-black">Peer Radar is for Campus Members</h3>
                  <p className="text-xs text-brand-gray leading-relaxed">
                    As a Visitor, you have full access to the <strong>Search</strong> and <strong>Directions</strong> tabs, building info, and campus event venues. Peer location sharing is restricted to verified students, faculty, and club organizers.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('search')}
                    className="btn-pill-black btn-pill-sm cursor-pointer"
                  >
                    Explore Campus Venues
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Interactive MapLibre GL Canvas */}
      <div className={`${mobilePanel === 'map' ? 'flex' : 'hidden md:flex'} flex-1 h-full relative z-0`}>
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Top-Left Live GPS, Simulate Pin & Google-Maps-Style Layers Switcher */}
        <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 max-w-[calc(100%-64px)]">
          <button
            type="button"
            onClick={() => {
              setSimulatePinMode(false);
              if (!liveGpsEnabled && !('geolocation' in navigator)) {
                setGpsStatusText('Geolocation is unavailable in this browser — use Simulate Pin instead.');
                return;
              }
              setLiveGpsEnabled((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shadow-lg border transition-all cursor-pointer ${
              liveGpsEnabled
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-white/95 text-brand-black border-brand-gray-light hover:border-brand-black'
            }`}
          >
            <Crosshair size={13} className={liveGpsEnabled ? 'animate-pulse' : ''} />
            <span>{liveGpsEnabled ? 'Live GPS On' : 'My Live GPS'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLiveGpsEnabled(false);
              setSimulatePinMode((prev) => {
                const next = !prev;
                setGpsStatusText(next ? 'Click anywhere inside the AU boundary to drop your live pin.' : '');
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shadow-lg border transition-all cursor-pointer ${
              simulatePinMode
                ? 'bg-amber-500 text-brand-black border-amber-400'
                : 'bg-white/95 text-brand-black border-brand-gray-light hover:border-brand-black'
            }`}
          >
            <MapPin size={13} />
            <span>{simulatePinMode ? 'Tap Campus to Pin' : 'Simulate Pin'}</span>
          </button>

          <button
            type="button"
            title="Recenter map on Ahmedabad University"
            onClick={() => mapRef.current?.flyTo({ center: [AU_CENTER.lng, AU_CENTER.lat], zoom: 17.5, pitch: 0, duration: 600 })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold shadow-lg border bg-white/95 text-brand-black border-brand-gray-light hover:border-brand-black cursor-pointer"
          >
            <LocateFixed size={13} />
          </button>

          <div className="p-0.5 rounded-full bg-white/95 border border-brand-gray-light shadow-lg flex items-center gap-0.5 text-[11px] font-bold">
            {[
              { id: 'street', label: 'Map' },
              { id: 'satellite', label: 'Satellite' },
              { id: 'vector', label: '3D' }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMapStyle(m.id)}
                className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                  mapStyleMode === m.id ? 'bg-brand-black text-white' : 'text-brand-gray hover:text-brand-black'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {gpsStatusText && (
            <div className="px-3 py-1.5 rounded-full bg-brand-black/90 text-white text-[11px] font-medium shadow-lg">
              {gpsStatusText}
            </div>
          )}
        </div>

        {/* Google Maps-Style Live Turn-by-Turn Navigation Banner */}
        {routingMode && routeDetails && (
          <div className="absolute top-16 left-3 right-3 md:right-14 md:max-w-md z-10 rounded-2xl bg-[#0f5338] text-white shadow-2xl border border-emerald-400/30 p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                  <StepIcon maneuver={currentStepManeuver} step={currentStepText} size={18} />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                    Step {activeStepIdx + 1} of {routeDetails.steps.length} • {routeDetails.duration} min ({routeDetails.distance}m)
                  </div>
                  <div className="text-xs sm:text-sm font-bold leading-snug">{currentStepText}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSimulatingWalk(false);
                  setRoutingMode(false);
                  setActiveRoutePath(null);
                  setRouteNodes([]);
                  setRouteDetails(null);
                }}
                aria-label="Exit navigation"
                className="text-white/70 hover:text-white cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/15 text-[11px] font-bold">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeStepIdx <= 0}
                  onClick={() => handleFocusStep(Math.max(0, activeStepIdx - 1))}
                  className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 cursor-pointer inline-flex items-center gap-0.5"
                >
                  <ChevronLeft size={13} /> Prev
                </button>
                <button
                  type="button"
                  disabled={activeStepIdx >= routeDetails.steps.length - 1}
                  onClick={() => handleFocusStep(Math.min(routeDetails.steps.length - 1, activeStepIdx + 1))}
                  className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 cursor-pointer inline-flex items-center gap-0.5"
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
              {activeRoutePath && activeRoutePath.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setIsSimulatingWalk((prev) => !prev)}
                  className={`px-3 py-1 rounded-full inline-flex items-center gap-1 cursor-pointer ${
                    isSimulatingWalk ? 'bg-red-500 text-white' : 'bg-brand-yellow text-brand-black'
                  }`}
                >
                  {isSimulatingWalk ? <Square size={10} /> : <Play size={10} />}
                  {isSimulatingWalk ? 'Stop Walk' : 'Simulate Walk'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Selected Venue Detail & Events Card */}
        {activeLocation && (
          <div className="absolute bottom-16 md:bottom-5 left-3 right-3 md:left-4 md:right-auto md:w-96 z-10 rounded-2xl bg-white/95 backdrop-blur-xl border border-brand-gray-light shadow-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                  {activeLocation.LocationCategory?.Category_name || 'Campus Venue'}
                </span>
                <h3 className="font-bold text-sm text-brand-black leading-snug">{activeLocation.Name}</h3>
                <p className="text-[11px] text-brand-gray">
                  {activeLocation.Building_name} • {activeLocation.Floor_level}
                </p>
              </div>
              <button
                onClick={() => setActiveLocation(null)}
                aria-label="Close venue card"
                className="text-brand-gray hover:text-brand-black cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {activeLocation.Details_popup && (
              <p className="text-xs text-slate-600 leading-relaxed">{activeLocation.Details_popup}</p>
            )}

            {activeVenueEvents.length > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                  <Calendar size={11} /> Upcoming Events Here ({activeVenueEvents.length})
                </div>
                {activeVenueEvents.slice(0, 2).map((evt) => (
                  <Link
                    key={evt.Event_id}
                    to={`/events?q=${encodeURIComponent(evt.Title)}`}
                    className="flex items-center justify-between text-[11px] font-semibold text-brand-black hover:text-amber-700"
                  >
                    <span className="truncate pr-2">{evt.Title}</span>
                    <ExternalLink size={11} className="shrink-0" />
                  </Link>
                ))}
              </div>
            )}

            <button
              onClick={() => handleNavigateToLocation(activeLocation)}
              className="btn-pill-black w-full justify-center py-2 text-xs cursor-pointer"
            >
              <Navigation size={13} className="text-brand-yellow" />
              <span>{userPosition ? 'Navigate from My Position' : 'Directions to Venue'}</span>
            </button>
          </div>
        )}

        {/* Selected Peer Card */}
        {selectedPeer && (
          <div className="absolute bottom-16 md:bottom-5 left-3 right-3 md:left-4 md:right-auto md:w-80 z-10 rounded-2xl bg-brand-black text-white border border-white/15 shadow-2xl p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold text-emerald-400 uppercase flex items-center gap-1">
                  <Radio size={11} className="animate-pulse" /> Active Peer • {formatAge(selectedPeer.last_ping_time)}
                </div>
                <h3 className="font-bold text-sm text-white mt-0.5">{selectedPeer.User?.Name}</h3>
                <p className="text-[11px] text-white/60">
                  {selectedPeer.floor_level} • {selectedPeer.User?.Role?.Role_name || 'Student'}
                </p>
              </div>
              <button onClick={() => setSelectedPeer(null)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {selectedPeer.status_activity && (
              <p className="text-xs text-brand-yellow italic">&ldquo;{selectedPeer.status_activity}&rdquo;</p>
            )}
            <button
              onClick={() => handleNavigateToPeer(selectedPeer)}
              className="btn-pill-yellow w-full justify-center py-2 text-xs cursor-pointer"
            >
              <Navigation size={13} /> Walk Toward Nearest Venue
            </button>
          </div>
        )}
      </div>

      {/* Mobile Floating Drawer Switcher */}
      <div className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 p-1 rounded-full bg-brand-black text-white shadow-2xl border border-white/15">
        <button
          type="button"
          onClick={() => setMobilePanel('map')}
          className={`px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            mobilePanel === 'map' ? 'bg-brand-yellow text-brand-black' : 'text-white/80'
          }`}
        >
          <MapIcon size={13} /> Map
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('panel')}
          className={`px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            mobilePanel === 'panel' ? 'bg-brand-yellow text-brand-black' : 'text-white/80'
          }`}
        >
          <List size={13} /> Venues &amp; Routes
        </button>
      </div>

      {showP2PModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-brand-gray-light p-6 sm:p-8 shadow-2xl space-y-4 text-brand-black">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-brand-yellow flex items-center justify-center text-brand-black">
                  <Radio size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-brand-black tracking-tight leading-tight">Peer Radar Beacon</h3>
                  <span className="text-[10px] text-brand-gray font-semibold tracking-wide">Privacy-focused ephemeral campus session</span>
                </div>
              </div>
              <button onClick={() => setShowP2PModal(false)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {beaconError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {beaconError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="label-dbtm">Duration</label>
                <select value={p2pDuration} onChange={(e) => setP2pDuration(Number(e.target.value))} className="input-dbtm">
                  <option value={15}>15 Minutes</option>
                  <option value={30}>30 Minutes</option>
                  <option value={60}>60 Minutes</option>
                </select>
              </div>
              <div>
                <label className="label-dbtm">Current Floor</label>
                <select value={p2pFloor} onChange={(e) => setP2pFloor(e.target.value)} className="input-dbtm">
                  <option>Ground Floor</option>
                  <option>1st Floor</option>
                  <option>2nd Floor</option>
                  <option>3rd Floor</option>
                </select>
              </div>
              <div>
                <label className="label-dbtm">Activity Status</label>
                <input
                  type="text"
                  value={p2pActivity}
                  onChange={(e) => setP2pActivity(e.target.value)}
                  placeholder="e.g. Studying at Library 2F"
                  className="input-dbtm"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleStartBeacon}
                className="btn-pill-black flex-1 justify-center py-3 text-xs cursor-pointer shadow-md"
              >
                {isBroadcasting ? 'Update Live Beacon' : `Start ${p2pDuration}-Min Beacon`}
              </button>
              {isBroadcasting && (
                <button
                  onClick={handleStopBeacon}
                  className="btn-pill-outline py-3 px-4 text-xs cursor-pointer"
                >
                  Stop
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CampusMap;
