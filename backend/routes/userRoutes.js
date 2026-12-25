const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate, requireRole } = require('../middleware/auth');
const { updateProfileSchema, updateUserStatusSchema, updateAdminPermissionsSchema, validate } = require('../utils/validation');

router.get('/me', authenticate, userController.getMyProfile);
router.patch('/me', authenticate, validate(updateProfileSchema), userController.updateMyProfile);

router.get('/', authenticate, requireRole('Admin', 'Faculty/Staff'), userController.getUsers);
router.patch('/:id/status', authenticate, requireRole('Admin', 'Faculty/Staff'), validate(updateUserStatusSchema), userController.updateUserStatus);
router.patch('/:id/admin-permissions', authenticate, requireRole('Admin'), validate(updateAdminPermissionsSchema), userController.updateAdminPermissions);
router.delete('/:id', authenticate, requireRole('Admin'), userController.deleteUser);

module.exports = router;
