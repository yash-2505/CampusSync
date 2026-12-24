const express = require('express');
const router = express.Router();
const locationController = require('../controllers/locationController');
const { authenticate, requireRole } = require('../middleware/auth');

router.get('/categories', locationController.getCategories);
router.post('/categories', authenticate, requireRole('Admin'), locationController.addCategory);

router.get('/nodes', locationController.getPathGraph);
router.get('/route', locationController.calculateRoute);

router.get('/', locationController.getLocations);
router.post('/', authenticate, requireRole('Admin'), locationController.addLocation);
router.put('/:id', authenticate, requireRole('Admin'), locationController.updateLocation);
router.delete('/:id', authenticate, requireRole('Admin'), locationController.deleteLocation);

module.exports = router;
