import React, { useState, useEffect, useCallback } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  Polygon,
  CircleMarker,
  useMap
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { io } from 'socket.io-client';
import {
  Search,
  Navigation,
  Layers,
  X,
  Compass,
  Radio,
  Lock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE, apiFetch } from '../lib/api';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const createCategoryIcon = (categoryName, isSelected = false) => {
  let color = '#2563eb';
  let label = 'POI';

  if (categoryName?.includes('Lab') || categoryName?.includes('Tech')) {
    color = '#0284c7';
    label = 'LAB';
  } else if (categoryName?.includes('Food') || categoryName?.includes('Cafe')) {
    color = '#ea580c';
    label = 'CAFE';
  } else if (categoryName?.includes('Library') || categoryName?.includes('Study')) {
    color = '#059669';
    label = 'LIB';
  } else if (categoryName?.includes('Sports') || categoryName?.includes('Athletic')) {
    color = '#db2777';
    label = 'ATH';
  } else if (categoryName?.includes('Health') || categoryName?.includes('Support')) {
    color = '#7c3aed';
    label = 'SUP';
  }

  return L.divIcon({
    className: 'custom-poi-marker',
    html: `
      <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
        <div style="width: ${isSelected ? '36px' : '30px'}; height: ${isSelected ? '36px' : '30px'}; border-radius: 9px; background: ${color}; border: 2px solid white; box-shadow: 0 4px 12px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; color: white; font-weight: 800; font-size: 10px; letter-spacing: 0.5px;">
          ${label}
        </div>
        <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 5px solid ${color}; margin-top: -1px;"></div>
      </div>
    `,
    iconSize: [36, 42],
    iconAnchor: [18, 40]
  });
};

const createPeerIcon = (name, color = '#2563eb') => {
  return L.divIcon({
    className: 'custom-peer-icon',
    html: `
      <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
        <div style="width: 30px; height: 30px; border-radius: 9999px; background: ${color}; border: 2px solid white; box-shadow: 0 4px 12px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; color: white; font-weight: 800; font-size: 10px;">
          ${(name || 'U').slice(0, 2).toUpperCase()}
        </div>
        <div style="background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(255,255,255,0.2); padding: 2px 7px; border-radius: 5px; color: white; font-size: 10px; font-weight: 700; margin-top: 2px; white-space: nowrap;">
          ${name}
        </div>
      </div>
    `,
    iconSize: [34, 46],
    iconAnchor: [17, 23]
  });
};

// Exact OpenStreetMap campus perimeter polygon for Ahmedabad University (Navrangpura)
const AU_BOUNDARY_POLYGON = [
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

const AU_CENTER = [23.0373, 72.5528];

function MapController({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, zoom || 17, { duration: 1.0 });
    }
  }, [center, zoom, map]);
  return null;
}

export const CampusMap = ({ initialQuery = '', targetLocationId = null }) => {
  const { user, ensureFreshToken } = useAuth();
  const [locations, setLocations] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedFloor, setSelectedFloor] = useState('All');
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeLocation, setActiveLocation] = useState(null);
  const [mapCenter, setMapCenter] = useState(AU_CENTER);

  // Dijkstra Corridor Routing State
  const [routingMode, setRoutingMode] = useState(false);
  const [routeStartId, setRouteStartId] = useState('');
  const [routeEndId, setRouteEndId] = useState('');
  const [avoidStairs, setAvoidStairs] = useState(false);
  const [activeRoutePath, setActiveRoutePath] = useState(null);
  const [routeNodes, setRouteNodes] = useState([]);
  const [routeDetails, setRouteDetails] = useState(null);

  // Real-time P2P Peer Radar State
  const canUsePeerRadar = user && user.role !== 'Visitor';
  const [showPeerRadar, setShowPeerRadar] = useState(true);
  const [showP2PModal, setShowP2PModal] = useState(false);
  const [p2pDuration, setP2pDuration] = useState(15);
  const [p2pFloor, setP2pFloor] = useState('Ground Floor');
  const [p2pActivity, setP2pActivity] = useState('Studying on campus');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [peerFriends, setPeerFriends] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [locRes, catRes] = await Promise.all([
          fetch(`${API_BASE}/api/locations`),
          fetch(`${API_BASE}/api/locations/categories`)
        ]);

        if (locRes.ok) {
          const locs = await locRes.json();
          setLocations(locs);
          if (targetLocationId) {
            const target = locs.find((l) => l.Location_id.toString() === targetLocationId.toString());
            if (target) {
              setActiveLocation(target);
              setMapCenter([Number(target.Latitude), Number(target.Longitude)]);
            }
          }
        }
        if (catRes.ok) setCategories(await catRes.json());
      } catch (err) {
        console.error('Failed to load map data:', err);
      }
    };
    fetchData();
  }, [targetLocationId]);

  // Fetch active peers and connect Socket.io for campus members
  useEffect(() => {
    if (!canUsePeerRadar) {
      setPeerFriends([]);
      return;
    }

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
    };
  }, [canUsePeerRadar, user?.id, ensureFreshToken]);

  const calculateRoute = useCallback(async (startId, endId, stairFree = avoidStairs) => {
    if (!startId || !endId) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/locations/route?fromLocationId=${startId}&toLocationId=${endId}&avoidStairs=${stairFree}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setActiveRoutePath(data.coordinates);
      setRouteNodes(data.nodes || []);
      setRouteDetails({
        from: data.from,
        to: data.to,
        distance: data.distance,
        duration: data.duration,
        hasStairs: data.hasStairs,
        steps: data.steps || []
      });
    } catch (err) {
      console.error('Route calculation failed:', err);
    }
  }, [avoidStairs]);

  const handleStartBeacon = async () => {
    if (!canUsePeerRadar) return;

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
        if (res.ok) {
          setIsBroadcasting(true);
          setShowP2PModal(false);
        }
      } catch (err) {
        console.error('Failed to start beacon:', err);
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const dLat = Math.abs(pos.coords.latitude - 23.0373);
          const dLng = Math.abs(pos.coords.longitude - 72.5528);
          if (dLat < 0.0016 && dLng < 0.0018) {
            submitPosition(pos.coords.latitude, pos.coords.longitude);
          } else {
            submitPosition(23.0371, 72.5528);
          }
        },
        () => submitPosition(23.0371, 72.5528),
        { timeout: 3000 }
      );
    } else {
      submitPosition(23.0371, 72.5528);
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

  const filteredLocations = locations.filter((loc) => {
    const matchesSearch = !searchQuery ||
      loc.Name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      loc.Building_name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' ||
      loc.LocationCategory?.Category_name === selectedCategory;
    const matchesFloor = selectedFloor === 'All' ||
      loc.Floor_level.includes(selectedFloor);

    return matchesSearch && matchesCategory && matchesFloor;
  });

  return (
    <div className="relative w-full h-full flex flex-col md:flex-row overflow-hidden bg-slate-50">

      <div className="relative w-full md:w-96 lg:w-[420px] bg-white/90 backdrop-blur-xl border-r border-brand-gray-light flex flex-col z-20 shadow-xl shrink-0 h-auto md:h-full overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none z-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(0, 0, 0, 0.035) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(0, 0, 0, 0.035) 1px, transparent 1px)
            `,
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative z-10 flex flex-col h-full overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-brand-gray-light/60 space-y-3 bg-white/60 backdrop-blur-xs">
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
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-off-white border border-brand-gray-light text-brand-gray-dark text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{filteredLocations.length} Venues</span>
              </div>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search building, lab, venue..."
                className="input-dbtm pl-9 pr-8 py-2 text-xs rounded-xl bg-white border border-brand-gray-light text-brand-black"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-gray hover:text-brand-black cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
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
          </div>

          {routingMode ? (
            <div className="p-4 sm:p-5 bg-white/95 border-b border-brand-gray-light space-y-3 shadow-xs overflow-y-auto max-h-[52%]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Navigation size={14} className="text-brand-yellow" />
                  <span className="font-bold text-sm text-brand-black tracking-tight">
                    Corridor Pathfinding (Dijkstra)
                  </span>
                </div>
                <button
                  onClick={() => {
                    setRoutingMode(false);
                    setActiveRoutePath(null);
                    setRouteNodes([]);
                    setRouteDetails(null);
                  }}
                  className="text-brand-gray hover:text-brand-black cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="text-xs font-semibold text-brand-gray-dark block mb-1">Origin Venue</label>
                  <select
                    value={routeStartId}
                    onChange={(e) => {
                      setRouteStartId(e.target.value);
                      if (routeEndId) calculateRoute(e.target.value, routeEndId);
                    }}
                    className="w-full text-xs p-2 rounded-xl bg-brand-off-white border border-brand-gray-light text-brand-black"
                  >
                    <option value="">Select origin venue...</option>
                    {locations.map((loc) => (
                      <option key={loc.Location_id} value={loc.Location_id}>
                        {loc.Name} ({loc.Building_name})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-brand-gray-dark block mb-1">Destination Venue</label>
                  <select
                    value={routeEndId}
                    onChange={(e) => {
                      setRouteEndId(e.target.value);
                      if (routeStartId) calculateRoute(routeStartId, e.target.value);
                    }}
                    className="w-full text-xs p-2 rounded-xl bg-brand-off-white border border-brand-gray-light text-brand-black"
                  >
                    <option value="">Select destination venue...</option>
                    {locations.map((loc) => (
                      <option key={loc.Location_id} value={loc.Location_id}>
                        {loc.Name} ({loc.Building_name})
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-[11px] font-semibold text-brand-gray-dark cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={avoidStairs}
                    onChange={(e) => {
                      setAvoidStairs(e.target.checked);
                      if (routeStartId && routeEndId) calculateRoute(routeStartId, routeEndId, e.target.checked);
                    }}
                  />
                  <span>Prefer stair-free accessible route</span>
                </label>
              </div>

              {routeDetails && (
                <div className="p-3 rounded-xl bg-brand-off-white border border-brand-gray-light space-y-2 text-xs shadow-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-brand-black font-semibold text-xs">Walking Estimate</span>
                    <div className="flex items-center gap-1.5">
                      {routeDetails.hasStairs && (
                        <span className="pill-badge bg-amber-100 text-amber-800 text-[10px]">STAIRS</span>
                      )}
                      <span className="pill-badge bg-brand-yellow text-brand-black text-[10px] font-bold">
                        {routeDetails.distance}m • ~{routeDetails.duration} min
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5 pt-1.5 border-t border-brand-gray-light">
                    {routeDetails.steps.map((step, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-[11px] text-brand-gray">
                        <span className="font-bold text-brand-black">{idx + 1}.</span>
                        <span className="font-medium">{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="px-4 py-2.5 border-b border-brand-gray-light/60 flex items-center justify-between gap-2 bg-white/60 backdrop-blur-xs">
              <button
                onClick={() => {
                  setRoutingMode(true);
                  if (locations.length >= 2) {
                    setRouteStartId(locations[0].Location_id);
                    setRouteEndId(locations[1].Location_id);
                    calculateRoute(locations[0].Location_id, locations[1].Location_id);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer bg-white hover:bg-brand-black hover:text-white border border-brand-gray-light text-brand-black shadow-xs"
              >
                <Navigation size={12} className="text-brand-yellow" />
                <span>Route Planner</span>
              </button>

              {canUsePeerRadar ? (
                <button
                  onClick={() => setShowPeerRadar(!showPeerRadar)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border shadow-xs ${
                    showPeerRadar
                      ? 'bg-brand-black text-white border-brand-black'
                      : 'bg-white text-brand-gray border-brand-gray-light hover:text-brand-black hover:border-brand-black'
                  }`}
                >
                  <Radio size={12} className={showPeerRadar ? 'text-brand-yellow animate-pulse' : 'text-brand-gray'} />
                  <span>Peer Radar ({peerFriends.length})</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-brand-off-white text-brand-gray border border-brand-gray-light">
                  <Lock size={11} /> Campus Members Only
                </span>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {filteredLocations.map((loc) => {
              const isSelected = activeLocation?.Location_id === loc.Location_id;
              return (
                <div
                  key={loc.Location_id}
                  onClick={() => {
                    setActiveLocation(loc);
                    setMapCenter([Number(loc.Latitude), Number(loc.Longitude)]);
                  }}
                  className={`p-3.5 rounded-2xl cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-white border-2 border-brand-black shadow-card'
                      : 'bg-white/85 hover:bg-white border border-brand-gray-light hover:border-brand-black/40 shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-xs text-brand-black leading-tight">{loc.Name}</div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200/80 shrink-0">
                      <Layers size={10} className="text-slate-400" />
                      <span>{loc.Floor_level}</span>
                    </span>
                  </div>
                  <div className="text-[11px] text-brand-gray mt-1 truncate font-medium">
                    {loc.Building_name} • {loc.LocationCategory?.Category_name || 'Academic'}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 border-t border-brand-gray-light bg-white/95 backdrop-blur-md space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-brand-black tracking-tight">
                <Layers size={13} className="text-amber-500" />
                <span>Floor Level</span>
                <span className="text-[10px] font-semibold text-brand-gray px-1.5 py-0.5 rounded-md bg-brand-off-white border border-brand-gray-light">
                  {selectedFloor === 'All' ? 'All Floors' : `${selectedFloor} View`}
                </span>
              </div>

              {canUsePeerRadar && (
                <button
                  onClick={() => setShowP2PModal(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer shadow-xs transition-colors ${
                    isBroadcasting
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-brand-black hover:bg-gray-800 text-white'
                  }`}
                >
                  <Radio size={11} className="text-brand-yellow animate-pulse" />
                  <span>{isBroadcasting ? 'Beacon Active' : 'Share Live GPS'}</span>
                </button>
              )}
            </div>

            <div className="p-1 rounded-xl bg-brand-off-white border border-brand-gray-light flex items-center gap-1 w-full">
              {[
                { id: 'All', label: 'All' },
                { id: 'Ground', label: 'Ground' },
                { id: '1st', label: '1st Fl' },
                { id: '2nd', label: '2nd Fl' },
                { id: '3rd', label: '3rd Fl' }
              ].map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setSelectedFloor(id)}
                  className={`flex-1 py-1.5 text-center text-xs font-semibold rounded-lg transition-all cursor-pointer ${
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
        </div>
      </div>

      <div className="flex-1 h-full relative z-0">
        <MapContainer center={mapCenter} zoom={17} scrollWheelZoom={true} className="w-full h-full">
          <MapController center={mapCenter} zoom={17} />

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <Polygon
            positions={AU_BOUNDARY_POLYGON}
            pathOptions={{
              color: '#eab308',
              weight: 2,
              dashArray: '6, 6',
              fillColor: '#f4d000',
              fillOpacity: 0.06
            }}
          />

          {activeRoutePath && (
            <Polyline
              positions={activeRoutePath}
              color="#2563eb"
              weight={5}
              dashArray="6, 8"
              lineCap="round"
            />
          )}

          {routeNodes.map((n) => (
            <CircleMarker
              key={`node-${n.Node_id}`}
              center={[n.Latitude, n.Longitude]}
              radius={5}
              pathOptions={{ color: '#0A0A0A', fillColor: '#F4D000', fillOpacity: 1, weight: 2 }}
            >
              <Popup>
                <div className="text-xs font-bold">{n.Node_name}</div>
                <div className="text-[11px] text-slate-500">{n.Floor_level}</div>
              </Popup>
            </CircleMarker>
          ))}

          {filteredLocations.map((loc) => {
            const isSelected = activeLocation?.Location_id === loc.Location_id;
            return (
              <Marker
                key={loc.Location_id}
                position={[Number(loc.Latitude), Number(loc.Longitude)]}
                icon={createCategoryIcon(loc.LocationCategory?.Category_name, isSelected)}
                eventHandlers={{
                  click: () => setActiveLocation(loc),
                }}
              >
                <Popup>
                  <div className="p-2 min-w-[200px] text-xs space-y-1.5">
                    <div className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                      {loc.LocationCategory?.Category_name || 'Academic Venue'}
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm leading-tight">{loc.Name}</h4>
                    <p className="text-slate-500">{loc.Building_name} • {loc.Floor_level}</p>
                    {loc.Details_popup && (
                      <p className="text-[11px] text-slate-600 pt-1 border-t border-slate-100">{loc.Details_popup}</p>
                    )}

                    <button
                      onClick={() => {
                        setRoutingMode(true);
                        const startLocId = locations.find((l) => l.Location_id !== loc.Location_id)?.Location_id || loc.Location_id;
                        setRouteStartId(startLocId);
                        setRouteEndId(loc.Location_id);
                        calculateRoute(startLocId, loc.Location_id);
                      }}
                      className="mt-2 w-full py-1.5 bg-brand-black hover:bg-gray-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      Navigate to Venue
                    </button>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {canUsePeerRadar && showPeerRadar && peerFriends.map((peer) => (
            <Marker
              key={`peer-${peer.User_id || peer.location_ping_id}`}
              position={[Number(peer.Latitude), Number(peer.Longitude)]}
              icon={createPeerIcon(peer.User?.Name || 'Peer')}
            >
              <Popup>
                <div className="p-1.5 text-xs space-y-1">
                  <div className="text-[10px] font-bold text-emerald-600 uppercase flex items-center gap-1">
                    <Radio size={10} className="animate-pulse" /> Active Peer Radar
                  </div>
                  <div className="font-bold text-slate-900">{peer.User?.Name}</div>
                  <div className="text-slate-600">{peer.floor_level} • {peer.User?.Role?.Role_name || 'Student'}</div>
                  {peer.status_activity && (
                    <div className="text-[11px] text-slate-500 italic">"{peer.status_activity}"</div>
                  )}
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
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
