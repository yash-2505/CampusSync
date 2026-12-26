/**
 * Ahmedabad University (Navrangpura) campus boundary polygon and geofence helpers.
 */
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

const AU_CENTER = { lat: 23.0373, lng: 72.5528 };

// Campus polygon plus ~65m sidewalk/GPS jitter margin for Navrangpura campus
const AU_SAFE_BOUNDS = {
  minLat: 23.0350,
  maxLat: 23.0394,
  minLng: 72.5501,
  maxLng: 72.5554
};

function isPointInPolygon(lat, lng, polygon = AU_BOUNDARY_POLYGON) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const intersect = (yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isWithinAuCampus(lat, lng, allowSidewalkBuffer = true) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (isPointInPolygon(lat, lng)) return true;
  if (!allowSidewalkBuffer) return false;
  return (
    lat >= AU_SAFE_BOUNDS.minLat &&
    lat <= AU_SAFE_BOUNDS.maxLat &&
    lng >= AU_SAFE_BOUNDS.minLng &&
    lng <= AU_SAFE_BOUNDS.maxLng
  );
}

module.exports = {
  AU_BOUNDARY_POLYGON,
  AU_CENTER,
  AU_SAFE_BOUNDS,
  isPointInPolygon,
  isWithinAuCampus
};
