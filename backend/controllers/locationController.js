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

function findNearestNode(location, nodes) {
  let best = null;
  let bestScore = Infinity;
  for (const node of nodes) {
    const dist = haversineMeters(
      Number(location.Latitude),
      Number(location.Longitude),
      Number(node.Latitude),
      Number(node.Longitude)
    );
    const sameFloorBonus =
      node.Floor_level.toLowerCase().includes(location.Floor_level.split(' ')[0].toLowerCase()) ? 0 : 15;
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

    const newLocation = await CampusLocation.create({
      Category_id: Number(Category_id),
      Name: Name.trim(),
      Building_name: Building_name.trim(),
      Floor_level: Floor_level.trim(),
      Latitude: Number(Latitude),
      Longitude: Number(Longitude),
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
    await loc.update({
      Category_id: Category_id !== undefined ? Number(Category_id) : loc.Category_id,
      Name: Name !== undefined ? Name.trim() : loc.Name,
      Building_name: Building_name !== undefined ? Building_name.trim() : loc.Building_name,
      Floor_level: Floor_level !== undefined ? Floor_level.trim() : loc.Floor_level,
      Latitude: Latitude !== undefined ? Number(Latitude) : loc.Latitude,
      Longitude: Longitude !== undefined ? Number(Longitude) : loc.Longitude,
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
    const { fromLocationId, toLocationId, avoidStairs } = req.query;
    if (!fromLocationId || !toLocationId) {
      return res.status(400).json({ error: 'fromLocationId and toLocationId are required' });
    }

    const [startLoc, endLoc, nodes, edges] = await Promise.all([
      CampusLocation.findByPk(fromLocationId),
      CampusLocation.findByPk(toLocationId),
      MapPathNode.findAll(),
      MapPathEdge.findAll()
    ]);

    if (!startLoc || !endLoc) {
      return res.status(404).json({ error: 'Start or destination location not found' });
    }

    if (String(fromLocationId) === String(toLocationId)) {
      return res.json({
        from: startLoc.Name,
        to: endLoc.Name,
        distance: 0,
        duration: 0,
        hasStairs: false,
        coordinates: [[Number(startLoc.Latitude), Number(startLoc.Longitude)]],
        nodes: [],
        steps: [`You are already at ${startLoc.Name} (${startLoc.Building_name}).`]
      });
    }

    if (nodes.length === 0 || edges.length === 0) {
      const dist = Math.round(haversineMeters(Number(startLoc.Latitude), Number(startLoc.Longitude), Number(endLoc.Latitude), Number(endLoc.Longitude)));
      return res.json({
        from: startLoc.Name,
        to: endLoc.Name,
        distance: dist,
        duration: Math.max(1, Math.round(dist / 75)),
        hasStairs: startLoc.Floor_level !== endLoc.Floor_level,
        coordinates: [
          [Number(startLoc.Latitude), Number(startLoc.Longitude)],
          [Number(endLoc.Latitude), Number(endLoc.Longitude)]
        ],
        nodes: [],
        steps: [
          `Exit ${startLoc.Building_name} (${startLoc.Floor_level})`,
          `Walk toward ${endLoc.Building_name}`,
          `Arrive at ${endLoc.Name} (${endLoc.Floor_level})`
        ]
      });
    }

    const startNode = findNearestNode(startLoc, nodes);
    const endNode = findNearestNode(endLoc, nodes);

    // Build adjacency list
    const nodeMap = new Map(nodes.map((n) => [n.Node_id, n]));
    const adj = new Map();
    for (const n of nodes) adj.set(n.Node_id, []);
    for (const e of edges) {
      const penalty = avoidStairs === 'true' && e.is_stairs ? 5000 : 0;
      adj.get(e.source_node_id)?.push({
        to: e.target_node_id,
        weight: Number(e.distance_meters) + penalty,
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
      if (current === null || current === endNode.Node_id) break;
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
    const steps = [`Exit ${startLoc.Name} (${startLoc.Building_name} • ${startLoc.Floor_level})`];
    const coordinates = [[Number(startLoc.Latitude), Number(startLoc.Longitude)]];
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
        const edge = prevEdge.get(pathIds[i]);
        if (edge) {
          totalMeters += edge.distance;
          if (edge.is_stairs) {
            hasStairs = true;
            steps.push(`Take stairs/elevator (${Math.round(edge.distance)}m) via ${node.Node_name} to ${node.Floor_level}`);
          } else {
            steps.push(`Walk ${Math.round(edge.distance)}m along ${node.Node_name}`);
          }
        }
      } else {
        steps.push(`Head to ${node.Node_name} (${node.Floor_level})`);
      }
    }

    coordinates.push([Number(endLoc.Latitude), Number(endLoc.Longitude)]);
    steps.push(`Arrive at ${endLoc.Name} (${endLoc.Building_name} • ${endLoc.Floor_level})`);

    const roundedMeters = Math.round(totalMeters) || Math.round(haversineMeters(
      Number(startLoc.Latitude), Number(startLoc.Longitude),
      Number(endLoc.Latitude), Number(endLoc.Longitude)
    ));
    const walkMinutes = Math.max(1, Math.round(roundedMeters / 75));

    res.json({
      from: startLoc.Name,
      to: endLoc.Name,
      distance: roundedMeters,
      duration: walkMinutes,
      hasStairs,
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
