'use strict';

const itemService = require('../services/itemService');
const aiEngineService = require('../services/aiEngineService');
const visualSearchService = require('../services/visualSearchService');
const { success, paginated, asyncHandler, buildPagination } = require('../utils/response');

const analyzeImage = asyncHandler(async (req, res) => {
  const analysis = await aiEngineService.analyzeItemImage(req.file);
  return success(res, 200, analysis, 'Image analyzed by ReWearX AI Engine.');
});

// POST /search/visual  — photo -> AI Engine attributes -> ranked catalogue matches.
const visualSearch = asyncHandler(async (req, res) => {
  const limit = Math.min(30, Math.max(1, parseInt(req.body?.limit || '12', 10) || 12));
  const result = await visualSearchService.search(req.file, {
    viewerUserId: req.user?.id || null,
    limit,
  });
  return success(res, 200, result, 'Visual search results.');
});

const shouldUseNlpSearch = (req, searchQuery) => {
  if (!searchQuery) return false;
  const maxDistRaw = req.query.maxDistanceKm ?? req.query.radius;
  const hasGeoFilter =
    maxDistRaw !== undefined || req.query.sortBy === 'nearest';
  const hasStructuredFilters = Boolean(
    req.query.categoryId ||
      req.query.gender ||
      req.query.condition ||
      req.query.size ||
      req.query.color ||
      req.query.sleeveLength ||
      req.query.pattern ||
      req.query.occasion ||
      req.query.season ||
      req.query.brand ||
      req.query.location ||
      (req.query.sortBy && req.query.sortBy !== 'recent')
  );
  return !hasGeoFilter && !hasStructuredFilters;
};

const create = asyncHandler(async (req, res) => {
  const item = await itemService.createItem(req.user.id, req.body, req.files || []);
  return success(res, 201, item, 'Item created.');
});

const list = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '20', 10);
  const searchQuery = (req.query.search || req.query.q || req.query.searchQuery || '').trim();

  const maxDistRaw = req.query.maxDistanceKm ?? req.query.radius;
  if (shouldUseNlpSearch(req, searchQuery)) {
    const nlpService = require('../services/nlpSearchService');
    const nlpResults = await nlpService.nlpSearch(searchQuery, req.user?.id, limit);
    if (nlpResults && nlpResults.length > 0) {
      return paginated(
        res,
        200,
        nlpResults,
        buildPagination(nlpResults.length, page, limit),
        'NLP search results.'
      );
    }
  }
  const filters = {
    categoryId: req.query.categoryId ? parseInt(req.query.categoryId, 10) : undefined,
    gender: req.query.gender,
    condition: req.query.condition,
    size: req.query.size,
    color: req.query.color,
    sleeveLength: req.query.sleeveLength,
    pattern: req.query.pattern,
    occasion: req.query.occasion,
    season: req.query.season,
    brand: req.query.brand,
    location: req.query.location,
    lat: req.query.lat !== undefined ? parseFloat(req.query.lat) : undefined,
    lng: req.query.lng !== undefined ? parseFloat(req.query.lng) : undefined,
    maxDistanceKm: maxDistRaw !== undefined ? parseFloat(maxDistRaw) : undefined,
    sortBy: req.query.sortBy,
    q: searchQuery || undefined,
    excludeUserId: req.user?.id,
    viewerUserId: req.user?.id,
  };

  const result = await itemService.listItems(filters, page, limit);
  return paginated(
    res,
    200,
    result.items,
    buildPagination(result.count, page, limit),
    'Items fetched.'
  );
});

const nearby = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '20', 10);
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const radiusRaw = req.query.radius ?? req.query.maxDistanceKm;
  const radiusKm = radiusRaw !== undefined ? parseFloat(radiusRaw) : 10;

  const result = await itemService.getNearbyItems(
    {
      lat,
      lng,
      radiusKm,
      categoryId: req.query.categoryId ? parseInt(req.query.categoryId, 10) : undefined,
      gender: req.query.gender,
      condition: req.query.condition,
      viewerUserId: req.user?.id || null,
    },
    page,
    limit
  );

  return paginated(
    res,
    200,
    result.items,
    buildPagination(result.count, page, limit),
    'Nearby items fetched.'
  );
});

const getOne = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const item = await itemService.getItemById(id, req.user?.id || null);
  itemService.incrementView(id).catch(() => null);
  return success(res, 200, item, 'Item fetched.');
});

const update = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const item = await itemService.updateItem(id, req.user.id, req.body);
  return success(res, 200, item, 'Item updated.');
});

const remove = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await itemService.deleteItem(id, req.user.id);
  return success(res, 200, null, 'Item removed.');
});

const getByUser = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '20', 10);
  const isOwner = Boolean(req.user && req.user.id === userId);
  const result = await itemService.getUserItems(
    userId,
    page,
    limit,
    isOwner,
    req.user?.id || null
  );
  return paginated(
    res,
    200,
    result.items,
    buildPagination(result.count, page, limit),
    'User items fetched.'
  );
});

const addImages = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const item = await itemService.addImages(id, req.user.id, req.files || []);
  return success(res, 200, item, 'Images uploaded.');
});

const removeImage = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const imgId = parseInt(req.params.imgId, 10);
  await itemService.deleteImage(id, imgId, req.user.id);
  return success(res, 200, null, 'Image deleted.');
});

const setPrimaryImage = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const imgId = parseInt(req.params.imgId, 10);
  const item = await itemService.setPrimaryImage(id, imgId, req.user.id);
  return success(res, 200, item, 'Primary image set.');
});

const search = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '20', 10);
  const searchQuery = (req.query.search || req.query.q || req.query.searchQuery || '').trim();

  const maxDistRaw = req.query.maxDistanceKm ?? req.query.radius;
  if (shouldUseNlpSearch(req, searchQuery)) {
    const nlpService = require('../services/nlpSearchService');
    const nlpResults = await nlpService.nlpSearch(searchQuery, req.user?.id, limit);
    if (nlpResults && nlpResults.length > 0) {
      return paginated(
        res,
        200,
        nlpResults,
        buildPagination(nlpResults.length, page, limit),
        'NLP search results.'
      );
    }
  }
  const filters = {
    q: searchQuery || undefined,
    categoryId: req.query.categoryId ? parseInt(req.query.categoryId, 10) : undefined,
    gender: req.query.gender,
    condition: req.query.condition,
    size: req.query.size,
    color: req.query.color,
    sleeveLength: req.query.sleeveLength,
    pattern: req.query.pattern,
    occasion: req.query.occasion,
    season: req.query.season,
    brand: req.query.brand,
    location: req.query.location,
    lat: req.query.lat !== undefined ? parseFloat(req.query.lat) : undefined,
    lng: req.query.lng !== undefined ? parseFloat(req.query.lng) : undefined,
    maxDistanceKm: maxDistRaw !== undefined ? parseFloat(maxDistRaw) : undefined,
    sortBy: req.query.sortBy,
    excludeUserId: req.user?.id,
    viewerUserId: req.user?.id,
  };
  const result = await itemService.listItems(filters, page, limit);
  return paginated(
    res,
    200,
    result.items,
    buildPagination(result.count, page, limit),
    'Search results.'
  );
});

module.exports = {
  create,
  list,
  nearby,
  getOne,
  update,
  remove,
  getByUser,
  addImages,
  removeImage,
  setPrimaryImage,
  search,
  analyzeImage,
  visualSearch,
};
