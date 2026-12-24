const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate, requireRole } = require('../middleware/auth');

router.get('/', authenticate, requireRole('Admin', 'Faculty/Staff'), userController.getUsers);
router.patch('/:id/status', authenticate, requireRole('Admin', 'Faculty/Staff'), userController.updateUserStatus);
router.delete('/:id', authenticate, requireRole('Admin'), userController.deleteUser);

module.exports = router;
