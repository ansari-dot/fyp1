'use strict';

const router = require('express').Router();
const itemController = require('../controllers/itemController');
const validators = require('../utils/validators');
const { optionalAuth } = require('../middleware/authMiddleware');
const { uploadSingle } = require('../middleware/uploadMiddleware');

router.get('/', optionalAuth, validators.itemSearch, itemController.search);
router.post('/visual', optionalAuth, uploadSingle('image'), itemController.visualSearch);

module.exports = router;
