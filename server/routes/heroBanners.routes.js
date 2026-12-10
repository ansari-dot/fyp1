'use strict';

const router = require('express').Router();
const heroBannerController = require('../controllers/heroBannerController');
const validators = require('../utils/validators');
const { uploadSingle } = require('../middleware/uploadMiddleware');
const { authenticate } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/rbacMiddleware');

// Public route - get active banners for client
router.get('/active', heroBannerController.getActiveBanners);

// Admin routes
router.use(authenticate, requireAdmin);

router.get('/', heroBannerController.listAllBanners);
router.post('/reorder', heroBannerController.reorderBanners);
router.get('/:id', validators.idParamRule('id'), heroBannerController.getBannerById);
router.post('/', uploadSingle('image'), heroBannerController.createBanner);
router.put('/:id', validators.idParamRule('id'), uploadSingle('image'), heroBannerController.updateBanner);
router.delete('/:id', validators.idParamRule('id'), heroBannerController.deleteBanner);

module.exports = router;
