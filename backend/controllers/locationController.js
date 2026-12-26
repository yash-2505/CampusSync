const { Op } = require('sequelize');
const LocationCategory = require('../models/LocationCategory');
const CampusLocation = require('../models/CampusLocation');
const MapPathNode = require('../models/MapPathNode');
const MapPathEdge = require('../models/MapPathEdge');

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compassDirection(lat1, lon1, lat2, lon2) {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.cos(dLon);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(deg / 45) % 8];
}

function findNearestNode(point, nodes) {
  let best = null;
  let bestScore = Infinity;
  const floorPrefix = String(point.Floor_level || 'Ground').split(' ')[0].toLowerCase();
  for (const node of nodes) {
    const dist = haversineMeters(
      Number(point.Latitude),
      Number(point.Longitude),
      Number(node.Latitude),
      Number(node.Longitude)
    );
    const sameFloorBonus =
      node.Floor_level.toLowerCase().includes(floorPrefix) ? 0 : 15;
    const score = dist + sameFloorBonus;
    if (score < bestScore) {
      bestScore = score;
      best = node;
    }
  }
  return best;
}

const getCategories = async (req, res) => {
  try {
    const categories = await LocationCategory.findAll({ order: [['Category_id', 'ASC']] });
    res.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const addCategory = async (req, res) => {
  try {
    if (!req.user.Admin || !req.user.Admin.can_modify_facilities) {
      return res.status(403).json({ error: 'Admin does not have facility modification privilege' });
    }
    const { Category_name, Icon_marker, Description } = req.body;
    if (!Category_name || !Icon_marker) {
      return res.status(400).json({ error: 'Category name and icon marker are required' });
    }

    const newCategory = await LocationCategory.create({
      Category_name: Category_name.trim(),
      Icon_marker: Icon_marker.trim(),
      Description: Description ? Description.trim() : null
    });
    res.status(201).json(newCategory);
  } catch (error) {
    console.error('Error adding category:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const getLocations = async (req, res) => {
  try {
    const { categoryId, floor, q } = req.query;
    const where = {};
    if (categoryId) where.Category_id = categoryId;
    if (floor && floor !== 'All') where.Floor_level = { [Op.like]: `%${floor}%` };
    if (q) {
      where[Op.or] = [
        { Name: { [Op.like]: `%${q}%` } },
        { Building_name: { [Op.like]: `%${q}%` } }
      ];
    }

    const locations = await CampusLocation.findAll({
      where,
      include: [{ model: LocationCategory, attributes: ['Category_name', 'Icon_marker'] }],
      order: [['Location_id', 'ASC']]
    });
    res.json(locations);
  } catch (error) {
    console.error('Error fetching locations:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const addLocation = async (req, res) => {
  try {
    if (!req.user.Admin || !req.user.Admin.can_modify_facilities) {
      return res.status(403).json({ error: 'Admin does not have facility modification privilege' });
    }
    const { Category_id, Name, Building_name, Floor_level, Latitude, Longitude, Details_popup } = req.body;
    if (!Category_id || !Name || !Building_name || !Floor_level || Latitude === undefined || Longitude === undefined) {
      return res.status(400).json({ error: 'Please provide all required location fields' });
    }
    const lat = Number(Latitude);
    const lng = Number(Longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude coordinates' });
    }
    const category = await LocationCategory.findByPk(Number(Category_id));
    if (!category) {
      return res.status(404).json({ error: 'Location category not found' });
    }

    const newLocation = await CampusLocation.create({
      Category_id: category.Category_id,
      Name: Name.trim(),
      Building_name: Building_name.trim(),
      Floor_level: Floor_level.trim(),
      Latitude: lat,
      Longitude: lng,
      Details_popup: Details_popup ? Details_popup.trim() : null
    });

    const withCat = await CampusLocation.findByPk(newLocation.Location_id, {
      include: [{ model: LocationCategory, attributes: ['Category_name', 'Icon_marker'] }]
    });
    res.status(201).json(withCat);
  } catch (error) {
    console.error('Error adding location:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const updateLocation = async (req, res) => {
  try {
    if (!req.user.Admin || !req.user.Admin.can_modify_facilities) {
      return res.status(403).json({ error: 'Admin does not have facility modification privilege' });
    }
    const { id } = req.params;
    const loc = await CampusLocation.findByPk(id);
    if (!loc) return res.status(404).json({ error: 'Location not found' });

    const { Category_id, Name, Building_name, Floor_level, Latitude, Longitude, Details_popup } = req.body;
    const nextLat = Latitude !== undefined ? Number(Latitude) : Number(loc.Latitude);
    const nextLng = Longitude !== undefined ? Number(Longitude) : Number(loc.Longitude);
    if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng) || nextLat < -90 || nextLat > 90 || nextLng < -180 || nextLng > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude coordinates' });
    }
    if (Category_id !== undefined) {
      const cat = await LocationCategory.findByPk(Number(Category_id));
      if (!cat) return res.status(404).json({ error: 'Location category not found' });
    }

    await loc.update({
      Category_id: Category_id !== undefined ? Number(Category_id) : loc.Category_id,
      Name: Name !== undefined ? Name.trim() : loc.Name,
      Building_name: Building_name !== undefined ? Building_name.trim() : loc.Building_name,
      Floor_level: Floor_level !== undefined ? Floor_level.trim() : loc.Floor_level,
      Latitude: nextLat,
      Longitude: nextLng,
      Details_popup: Details_popup !== undefined ? Details_popup : loc.Details_popup
    });

    const updated = await CampusLocation.findByPk(id, {
      include: [{ model: LocationCategory, attributes: ['Category_name', 'Icon_marker'] }]
    });
    res.json(updated);
  } catch (error) {
    console.error('Error updating location:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const deleteLocation = async (req, res) => {
  try {
    if (!req.user.Admin || !req.user.Admin.can_modify_facilities) {
      return res.status(403).json({ error: 'Admin does not have facility modification privilege' });
    }
    const { id } = req.params;
    const loc = await CampusLocation.findByPk(id);
    if (!loc) return res.status(404).json({ error: 'Location not found' });
    await loc.destroy();
    res.json({ message: 'Location deleted successfully' });
  } catch (error) {
    console.error('Error deleting location:', error);
    res.status(500).json({ error: 'Cannot delete location referenced by existing events' });
  }
};

const getPathGraph = async (req, res) => {
  try {
    const [nodes, edges] = await Promise.all([
      MapPathNode.findAll({ order: [['Node_id', 'ASC']] }),
      MapPathEdge.findAll({ order: [['edge_id', 'ASC']] })
    ]);
    res.json({ nodes, edges });
  } catch (error) {
    console.error('Error fetching path graph:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const calculateRoute = async (req, res) => {
  try {
    const { fromLocationId, fromLat, fromLng, toLocationId, avoidStairs } = req.query;
    const hasCoordsOrigin = fromLat !== undefined && fromLng !== undefined && fromLat !== '' && fromLng !== '';
    if ((!fromLocationId && !hasCoordsOrigin) || !toLocationId) {
      return res.status(400).json({ error: 'Origin (fromLocationId or fromLat/fromLng) and toLocationId are required' });
    }

    const [startLoc, endLoc, nodes, edges] = await Promise.all([
      fromLocationId ? CampusLocation.findByPk(fromLocationId) : Promise.resolve(null),
      CampusLocation.findByPk(toLocationId),
      MapPathNode.findAll(),
      MapPathEdge.findAll()
    ]);

    if (!endLoc || (fromLocationId && !startLoc)) {
      return res.status(404).json({ error: 'Start or destination location not found' });
    }

    const originLat = startLoc ? Number(startLoc.Latitude) : Number(fromLat);
    const originLng = startLoc ? Number(startLoc.Longitude) : Number(fromLng);
    if (!Number.isFinite(originLat) || !Number.isFinite(originLng) || originLat < -90 || originLat > 90 || originLng < -180 || originLng > 180) {
      return res.status(400).json({ error: 'Invalid origin coordinates' });
    }

    const originPoint = startLoc || {
      Name: 'Your Current Location',
      Building_name: 'Live Campus Position',
      Floor_level: 'Ground Floor',
      Latitude: originLat,
      Longitude: originLng
    };

    if (startLoc && String(fromLocationId) === String(toLocationId)) {
      return res.json({
        from: startLoc.Name,
        to: endLoc.Name,
        distance: 0,
        duration: 0,
        hasStairs: false,
        stairFreeRequested: avoidStairs === 'true',
        coordinates: [[originLat, originLng]],
        nodes: [],
        steps: [`You are already at ${startLoc.Name} (${startLoc.Building_name}).`]
      });
    }

    if (nodes.length === 0 || edges.length === 0) {
      const dist = Math.round(haversineMeters(originLat, originLng, Number(endLoc.Latitude), Number(endLoc.Longitude)));
      const dir = compassDirection(originLat, originLng, Number(endLoc.Latitude), Number(endLoc.Longitude));
      return res.json({
        from: originPoint.Name,
        to: endLoc.Name,
        distance: dist,
        duration: Math.max(1, Math.round(dist / 75)),
        hasStairs: originPoint.Floor_level !== endLoc.Floor_level,
        stairFreeRequested: avoidStairs === 'true',
        coordinates: [
          [originLat, originLng],
          [Number(endLoc.Latitude), Number(endLoc.Longitude)]
        ],
        nodes: [],
        steps: [
          startLoc ? `Exit ${startLoc.Building_name} (${startLoc.Floor_level})` : 'Start from your current position',
          `Head ${dir} (~${dist}m) toward ${endLoc.Building_name}`,
          `Arrive at ${endLoc.Name} (${endLoc.Floor_level})`
        ]
      });
    }

    const startNode = findNearestNode(originPoint, nodes);
    const endNode = findNearestNode(endLoc, nodes);
    const preferStairFree = avoidStairs === 'true';

    // Build adjacency list (strictly exclude stairs when avoidStairs=true)
    const nodeMap = new Map(nodes.map((n) => [n.Node_id, n]));
    const adj = new Map();
    for (const n of nodes) adj.set(n.Node_id, []);
    for (const e of edges) {
      if (preferStairFree && e.is_stairs) continue;
      adj.get(e.source_node_id)?.push({
        to: e.target_node_id,
        weight: Number(e.distance_meters),
        distance: Number(e.distance_meters),
        is_stairs: Boolean(e.is_stairs)
      });
    }

    // Dijkstra shortest path
    const dist = new Map();
    const prev = new Map();
    const prevEdge = new Map();
    const unvisited = new Set(nodes.map((n) => n.Node_id));

    for (const id of unvisited) dist.set(id, Infinity);
    dist.set(startNode.Node_id, 0);

    while (unvisited.size > 0) {
      let current = null;
      let minD = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id);
        if (d < minD) {
          minD = d;
          current = id;
        }
      }
      if (current === null || current === endNode.Node_id || minD === Infinity) break;
      unvisited.delete(current);

      for (const neighbor of adj.get(current) || []) {
        if (!unvisited.has(neighbor.to)) continue;
        const alt = minD + neighbor.weight;
        if (alt < dist.get(neighbor.to)) {
          dist.set(neighbor.to, alt);
          prev.set(neighbor.to, current);
          prevEdge.set(neighbor.to, neighbor);
        }
      }
    }

    if (startNode.Node_id !== endNode.Node_id && !prev.has(endNode.Node_id)) {
      return res.status(422).json({
        error: preferStairFree
          ? 'No stair-free accessible route connects these two locations yet.'
          : 'No connected campus walkway found between these two locations.'
      });
    }

    // Reconstruct path
    const pathIds = [];
    let curr = endNode.Node_id;
    while (curr !== undefined) {
      pathIds.unshift(curr);
      if (curr === startNode.Node_id) break;
      curr = prev.get(curr);
    }

    let totalMeters = 0;
    let hasStairs = false;
    const steps = [
      startLoc
        ? `Start at ${startLoc.Name} (${startLoc.Building_name} • ${startLoc.Floor_level})`
        : 'Start from your live campus position'
    ];
    const coordinates = [[originLat, originLng]];
    const pathNodes = [];

    for (let i = 0; i < pathIds.length; i++) {
      const node = nodeMap.get(pathIds[i]);
      if (!node) continue;
      pathNodes.push({
        Node_id: node.Node_id,
        Node_name: node.Node_name,
        Floor_level: node.Floor_level,
        Latitude: Number(node.Latitude),
        Longitude: Number(node.Longitude)
      });
      coordinates.push([Number(node.Latitude), Number(node.Longitude)]);

      if (i > 0) {
        const prevNode = nodeMap.get(pathIds[i - 1]);
        const edge = prevEdge.get(pathIds[i]);
        if (edge) {
          totalMeters += edge.distance;
          const dir = prevNode
            ? compassDirection(Number(prevNode.Latitude), Number(prevNode.Longitude), Number(node.Latitude), Number(node.Longitude))
            : 'ahead';
          if (edge.is_stairs) {
            hasStairs = true;
            steps.push(`Take stairs (${Math.round(edge.distance)}m) via ${node.Node_name} to ${node.Floor_level}`);
          } else if (prevNode && prevNode.Floor_level !== node.Floor_level) {
            steps.push(`Take elevator/ramp (${Math.round(edge.distance)}m) via ${node.Node_name} to ${node.Floor_level}`);
          } else {
            steps.push(`Walk ${Math.round(edge.distance)}m ${dir} toward ${node.Node_name}`);
          }
        }
      } else {
        const entryDist = Math.round(haversineMeters(originLat, originLng, Number(node.Latitude), Number(node.Longitude)));
        const dir = compassDirection(originLat, originLng, Number(node.Latitude), Number(node.Longitude));
        if (entryDist >= 8) {
          totalMeters += entryDist;
          steps.push(`Head ${entryDist}m ${dir} to ${node.Node_name} (${node.Floor_level})`);
        } else {
          steps.push(`Enter ${node.Node_name} (${node.Floor_level})`);
        }
      }
    }

    const exitDist = Math.round(
      haversineMeters(Number(endNode.Latitude), Number(endNode.Longitude), Number(endLoc.Latitude), Number(endLoc.Longitude))
    );
    if (exitDist >= 8) totalMeters += exitDist;

    coordinates.push([Number(endLoc.Latitude), Number(endLoc.Longitude)]);
    steps.push(`Arrive at ${endLoc.Name} (${endLoc.Building_name} • ${endLoc.Floor_level})`);

    const roundedMeters = Math.round(totalMeters) || Math.round(haversineMeters(
      originLat, originLng,
      Number(endLoc.Latitude), Number(endLoc.Longitude)
    ));
    const walkMinutes = Math.max(1, Math.round(roundedMeters / 75));

    res.json({
      from: originPoint.Name,
      to: endLoc.Name,
      distance: roundedMeters,
      duration: walkMinutes,
      hasStairs,
      stairFreeRequested: preferStairFree,
      coordinates,
      nodes: pathNodes,
      steps
    });
  } catch (error) {
    console.error('Error calculating route:', error);
    res.status(500).json({ error: 'Internal server error calculating route' });
  }
};

module.exports = {
  getCategories,
  addCategory,
  getLocations,
  addLocation,
  updateLocation,
  deleteLocation,
  getPathGraph,
  calculateRoute
};
