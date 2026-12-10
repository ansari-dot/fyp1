'use strict';

const { Op } = require('sequelize');
const {
  ClothingItem,
  ClothingImage,
  ItemFeatures,
  Category,
  User,
  sequelize,
} = require('../models');
const ApiError = require('../utils/ApiError');
const cloudinaryService = require('./cloudinaryService');
const { generateAndStoreItemEmbedding } = require('./nlpSearchService');
const { getBlockedPeerIds, areUsersBlocked } = require('../utils/blockFilter');
const memoryCache = require('../utils/memoryCache');
const logger = require('../utils/logger');

const SWAPS_COUNT_LITERAL = sequelize.literal(
  '(SELECT COUNT(sr.id) FROM swap_requests AS sr WHERE sr.sender_item_id = ClothingItem.id OR sr.receiver_item_id = ClothingItem.id)'
);

const isValidCoordinatePair = (lat, lng) => {
  if (lat === undefined || lng === undefined || lat === null || lng === null) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180
  );
};

const buildDistanceLiteral = (lat, lng, respectPrivacy = false) => {
  if (!isValidCoordinatePair(lat, lng)) return null;
  const safeLat = Number(lat);
  const safeLng = Number(lng);
  const effLat = 'COALESCE(`ClothingItem`.`latitude`, `owner`.`latitude`)';
  const effLng = 'COALESCE(`ClothingItem`.`longitude`, `owner`.`longitude`)';
  const privacyGuard = respectPrivacy ? '`owner`.`show_distance` = 1 AND ' : '';
  return sequelize.literal(
    `(CASE WHEN ${privacyGuard}${effLat} IS NOT NULL AND ${effLng} IS NOT NULL THEN ROUND(6371 * ACOS(LEAST(1.0, GREATEST(-1.0, COS(RADIANS(${safeLat})) * COS(RADIANS(${effLat})) * COS(RADIANS(${effLng}) - RADIANS(${safeLng})) + SIN(RADIANS(${safeLat})) * SIN(RADIANS(${effLat}))))), 2) ELSE NULL END)`
  );
};

const buildBoundingBoxCondition = (lat, lng, radiusKm) => {
  const safeLat = Number(lat);
  const safeLng = Number(lng);
  const safeRadius = Number(radiusKm);
  const latDelta = safeRadius / 111.045;
  const cosLat = Math.max(0.01, Math.abs(Math.cos((safeLat * Math.PI) / 180)));
  const lngDelta = Math.min(180, safeRadius / (111.045 * cosLat));
  const minLat = Math.max(-90, safeLat - latDelta);
  const maxLat = Math.min(90, safeLat + latDelta);
  const minLng = safeLng - lngDelta;
  const maxLng = safeLng + lngDelta;

  const lngClause = (col) =>
    minLng < -180 || maxLng > 180
      ? `(${col} IS NOT NULL)`
      : `(${col} BETWEEN ${minLng} AND ${maxLng})`;

  return sequelize.literal(
    `((\`ClothingItem\`.\`latitude\` BETWEEN ${minLat} AND ${maxLat} AND ${lngClause('`ClothingItem`.`longitude`')}) OR (\`ClothingItem\`.\`latitude\` IS NULL AND \`owner\`.\`latitude\` BETWEEN ${minLat} AND ${maxLat} AND ${lngClause('`owner`.`longitude`')}))`
  );
};

const buildOwnerInclude = ({ requireActive = true, requireShowDistance = false } = {}) => ({
  model: User,
  as: 'owner',
  required: Boolean(requireActive || requireShowDistance),
  ...(requireActive || requireShowDistance
    ? {
        where: {
          ...(requireActive ? { status: 'active' } : {}),
          ...(requireShowDistance ? { showDistance: true } : {}),
        },
      }
    : {}),
  attributes: ['id', 'name', 'profileImage', 'location', 'showDistance'],
});

/**
 * Batch-hydrates swapsCount (per item) and avgRating/reviewCount (per owner)
 * using 2 indexed GROUP BY queries instead of N*3 correlated subqueries.
 */
const hydrateItemAggregates = async (items) => {
  if (!Array.isArray(items) || items.length === 0) return items;

  const itemIds = Array.from(new Set(items.map((it) => Number(it.id)).filter(Boolean)));
  const ownerIds = Array.from(
    new Set(items.map((it) => Number(it.owner?.id || it.userId)).filter(Boolean))
  );

  const [reviewRows, swapRows] = await Promise.all([
    ownerIds.length > 0
      ? sequelize.query(
          `SELECT reviewee_id AS ownerId,
                  ROUND(COALESCE(AVG(rating), 0), 2) AS avgRating,
                  COUNT(id) AS reviewCount
           FROM reviews
           WHERE reviewee_id IN (:ownerIds)
           GROUP BY reviewee_id`,
          { replacements: { ownerIds }, type: sequelize.QueryTypes.SELECT }
        )
      : Promise.resolve([]),
    itemIds.length > 0
      ? sequelize.query(
          `SELECT item_id AS itemId, COUNT(*) AS swapsCount
           FROM (
             SELECT sender_item_id AS item_id FROM swap_requests WHERE sender_item_id IN (:itemIds)
             UNION ALL
             SELECT receiver_item_id AS item_id FROM swap_requests WHERE receiver_item_id IN (:itemIds)
           ) AS item_swaps
           GROUP BY item_id`,
          { replacements: { itemIds }, type: sequelize.QueryTypes.SELECT }
        )
      : Promise.resolve([]),
  ]);

  const reviewMap = new Map();
  for (const r of reviewRows) {
    reviewMap.set(Number(r.ownerId), {
      avgRating: Number(r.avgRating ?? 0),
      reviewCount: Number(r.reviewCount ?? 0),
    });
  }

  const swapMap = new Map();
  for (const s of swapRows) {
    swapMap.set(Number(s.itemId), Number(s.swapsCount ?? 0));
  }

  for (const item of items) {
    const swapsCount = swapMap.get(Number(item.id)) ?? 0;
    if (item.dataValues) {
      item.dataValues.swapsCount = swapsCount;
    } else {
      item.swapsCount = swapsCount;
    }

    if (item.owner) {
      const stats = reviewMap.get(Number(item.owner.id)) || { avgRating: 0, reviewCount: 0 };
      if (item.owner.dataValues) {
        item.owner.dataValues.avgRating = stats.avgRating;
        item.owner.dataValues.reviewCount = stats.reviewCount;
      } else {
        item.owner.avgRating = stats.avgRating;
        item.owner.reviewCount = stats.reviewCount;
      }
    }
  }

  return items;
};

const includeOwnerAndImages = [
  buildOwnerInclude({ requireActive: false }),
  { model: Category, as: 'category' },
  { model: ClothingImage, as: 'images', separate: true, order: [['orderIndex', 'ASC']] },
];

const sanitizeCoordinates = (lat, lng) => {
  const hasLat = lat !== undefined && lat !== null && lat !== '';
  const hasLng = lng !== undefined && lng !== null && lng !== '';
  if (!hasLat || !hasLng) return { latitude: null, longitude: null };
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) {
    return { latitude: null, longitude: null };
  }
  return { latitude: nLat, longitude: nLng };
};

const createItem = async (userId, itemData, files = []) => {
  return sequelize.transaction(async (t) => {
    let { latitude, longitude } = sanitizeCoordinates(itemData.latitude, itemData.longitude);
    if (latitude === null || longitude === null) {
      const owner = await User.findByPk(userId, {
        attributes: ['latitude', 'longitude'],
        transaction: t,
      });
      if (owner?.latitude !== null && owner?.longitude !== null && owner?.latitude !== undefined) {
        latitude = owner.latitude;
        longitude = owner.longitude;
      }
    }

    const item = await ClothingItem.create(
      {
        userId,
        categoryId: itemData.categoryId || itemData.mainCategory,
        title: itemData.title,
        description: itemData.description || null,
        brand: itemData.brand || null,
        size: itemData.size,
        gender: itemData.gender,
        condition: itemData.condition,
        color: itemData.color || 'Other',
        sleeveLength: itemData.sleeveLength || 'short',
        pattern: itemData.pattern || 'plain',
        occasion: itemData.occasion || 'casual',
        season: itemData.season || 'undefined',
        productType: itemData.productType || null,
        department: itemData.department || null,
        style: itemData.style || null,
        fit: itemData.fit || null,
        neckline: itemData.neckline || null,
        length: itemData.length || null,
        pieceCount: itemData.pieceCount || null,
        location: itemData.location || 'Islamabad',
        latitude,
        longitude,
      },
      { transaction: t }
    );

    if (files && files.length > 0) {
      const uploaded = await cloudinaryService.uploadMultiple(files);
      const imageRecords = uploaded.map((u, idx) => ({
        itemId: item.id,
        url: u.url,
        publicId: u.publicId,
        isPrimary: idx === 0,
        orderIndex: idx,
      }));
      await ClothingImage.bulkCreate(imageRecords, { transaction: t });
    }

    await ItemFeatures.create(
      {
        itemId: item.id,
        extractedColor: itemData.color || null,
        extractedStyle: itemData.style || null,
        tags: itemData.tags || null,
      },
      { transaction: t }
    );
    return item;
  }).then(async (item) => {
    const fullItem = await getItemById(item.id, userId);
    generateAndStoreItemEmbedding(fullItem).catch((e) =>
      logger.warn(`[ITEM] Embedding generation skipped for new item ${fullItem.id}: ${e.message}`)
    );
    return fullItem;
  });
};

const getItemById = async (itemId, viewerUserId = null) => {
  const item = await ClothingItem.findByPk(itemId, {
    include: includeOwnerAndImages,
  });
  if (!item) throw ApiError.notFound('Item not found.');

  if (viewerUserId && viewerUserId !== item.userId) {
    const blocked = await areUsersBlocked(viewerUserId, item.userId);
    if (blocked) throw ApiError.notFound('Item not found.');
  }

  await hydrateItemAggregates([item]);
  return item;
};

const incrementView = async (itemId) => {
  await ClothingItem.increment('viewCount', { where: { id: itemId } });
};

const updateItem = async (itemId, userId, updates) => {
  const item = await ClothingItem.findByPk(itemId);
  if (!item) throw ApiError.notFound('Item not found.');
  if (item.userId !== userId) throw ApiError.forbidden('You do not own this item.');

  const allowed = [
    'title',
    'description',
    'categoryId',
    'mainCategory',
    'size',
    'gender',
    'condition',
    'color',
    'sleeveLength',
    'pattern',
    'occasion',
    'season',
    'productType',
    'department',
    'style',
    'fit',
    'neckline',
    'length',
    'pieceCount',
    'brand',
    'location',
    'latitude',
    'longitude',
    'isAvailable',
    'status',
  ];
  const data = {};
  allowed.forEach((k) => {
    if (updates[k] !== undefined) {
      if (k === 'mainCategory') {
        data.categoryId = updates[k];
      } else {
        data[k] = updates[k];
      }
    }
  });

  if (data.latitude !== undefined || data.longitude !== undefined) {
    const sanitized = sanitizeCoordinates(data.latitude, data.longitude);
    if (
      sanitized.latitude === null ||
      sanitized.longitude === null ||
      !isValidCoordinatePair(sanitized.latitude, sanitized.longitude)
    ) {
      data.latitude = null;
      data.longitude = null;
    } else {
      data.latitude = sanitized.latitude;
      data.longitude = sanitized.longitude;
    }
  }

  if (data.status) {
    data.isAvailable = data.status === 'available';
  } else if (data.isAvailable !== undefined) {
    data.status = data.isAvailable ? 'available' : 'unavailable';
  }

  await item.update(data);
  const updatedItem = await getItemById(itemId, userId);

  const semanticFields = [
    'title',
    'description',
    'categoryId',
    'brand',
    'gender',
    'color',
    'condition',
    'sleeveLength',
    'pattern',
    'occasion',
    'season',
  ];
  const semanticChanged = semanticFields.some((f) => data[f] !== undefined);
  if (semanticChanged) {
    generateAndStoreItemEmbedding(updatedItem).catch((e) =>
      logger.warn(`[ITEM] Embedding regeneration skipped for item ${itemId}: ${e.message}`)
    );
  }
  return updatedItem;
};

const deleteItem = async (itemId, userId) => {
  const item = await ClothingItem.findByPk(itemId, {
    include: [{ model: ClothingImage, as: 'images' }],
  });
  if (!item) throw ApiError.notFound('Item not found.');
  if (item.userId !== userId) throw ApiError.forbidden('You do not own this item.');

  await item.update({ isAvailable: false, status: 'unavailable' });

  if (item.images && item.images.length > 0) {
    await Promise.all(
      item.images.map((img) =>
        img.publicId ? cloudinaryService.deleteImage(img.publicId) : Promise.resolve()
      )
    );
  }
  return true;
};

const buildCatalogWhere = async (filters = {}) => {
  const where = { isAvailable: true, status: 'available' };

  if (filters.categoryId) {
    const catId = parseInt(filters.categoryId, 10);
    if (!isNaN(catId)) {
      const subcatIds = await memoryCache.getOrSet(
        `cat_children:${catId}`,
        10 * 60 * 1000,
        async () => {
          const subcats = await Category.findAll({
            where: { parentId: catId },
            attributes: ['id'],
          });
          return subcats.map((s) => s.id);
        }
      );
      if (subcatIds.length > 0) {
        where.categoryId = { [Op.in]: [catId, ...subcatIds] };
      } else {
        where.categoryId = catId;
      }
    }
  }
  if (filters.gender) where.gender = filters.gender;
  if (filters.condition) where.condition = filters.condition;
  if (filters.size) where.size = filters.size;
  if (filters.color) where.color = { [Op.like]: `%${filters.color}%` };
  if (filters.sleeveLength) where.sleeveLength = filters.sleeveLength;
  if (filters.pattern) where.pattern = filters.pattern;
  if (filters.occasion) where.occasion = filters.occasion;
  if (filters.season) where.season = filters.season;
  if (filters.brand) where.brand = { [Op.like]: `%${filters.brand}%` };
  if (filters.location) where.location = { [Op.like]: `%${filters.location}%` };

  if (filters.q) {
    where[Op.or] = [
      { title: { [Op.like]: `%${filters.q}%` } },
      { description: { [Op.like]: `%${filters.q}%` } },
      { brand: { [Op.like]: `%${filters.q}%` } },
      { location: { [Op.like]: `%${filters.q}%` } },
    ];
  }

  const viewerId = filters.viewerUserId || filters.excludeUserId || null;
  const blockedIds = viewerId ? await getBlockedPeerIds(viewerId) : [];
  const excludedUserIds = Array.from(
    new Set([
      ...(filters.excludeUserId ? [filters.excludeUserId] : []),
      ...blockedIds,
    ])
  );

  if (filters.userId) {
    if (excludedUserIds.includes(filters.userId)) {
      where.id = -1; // Empty result safely
    } else {
      where.userId = filters.userId;
    }
  } else if (excludedUserIds.length > 0) {
    where.userId = { [Op.notIn]: excludedUserIds };
  }

  return where;
};

const listItems = async (filters = {}, page = 1, limit = 20) => {
  const offset = (page - 1) * limit;
  const where = await buildCatalogWhere(filters);

  const hasCoords = isValidCoordinatePair(filters.lat, filters.lng);
  const maxDistanceKm =
    hasCoords &&
    filters.maxDistanceKm !== undefined &&
    Number.isFinite(Number(filters.maxDistanceKm)) &&
    Number(filters.maxDistanceKm) > 0
      ? Math.min(500, Math.max(0.5, Number(filters.maxDistanceKm)))
      : null;
  const enforceShowDistance = Boolean(hasCoords && (maxDistanceKm !== null || filters.sortBy === 'nearest'));
  const distanceLiteral = hasCoords ? buildDistanceLiteral(filters.lat, filters.lng, !enforceShowDistance) : null;

  const extraAttrs = [];
  if (filters.sortBy === 'most_swapped') {
    extraAttrs.push([SWAPS_COUNT_LITERAL, 'swapsCount']);
  }
  if (distanceLiteral) {
    extraAttrs.push([distanceLiteral, 'distanceKm']);
  }

  const andConditions = [];
  if (distanceLiteral && maxDistanceKm !== null) {
    andConditions.push(buildBoundingBoxCondition(filters.lat, filters.lng, maxDistanceKm));
    andConditions.push(sequelize.where(distanceLiteral, { [Op.lte]: maxDistanceKm }));
  }

  const finalWhere =
    andConditions.length > 0 ? { [Op.and]: [where, ...andConditions] } : where;

  let order = [['createdAt', 'DESC']];
  if (filters.sortBy === 'most_swapped') {
    order = [
      [SWAPS_COUNT_LITERAL, 'DESC'],
      ['viewCount', 'DESC'],
      ['createdAt', 'DESC'],
    ];
  } else if (filters.sortBy === 'nearest' && distanceLiteral) {
    order = [
      [sequelize.literal('distanceKm IS NULL'), 'ASC'],
      [distanceLiteral, 'ASC'],
      ['createdAt', 'DESC'],
    ];
  }

  const { rows, count } = await ClothingItem.findAndCountAll({
    where: finalWhere,
    ...(extraAttrs.length > 0 ? { attributes: { include: extraAttrs } } : {}),
    include: [
      buildOwnerInclude({ requireActive: true, requireShowDistance: enforceShowDistance }),
      { model: Category, as: 'category' },
      { model: ClothingImage, as: 'images', separate: true, order: [['orderIndex', 'ASC']] },
    ],
    order,
    limit,
    offset,
    distinct: true,
    subQuery: false,
  });

  await hydrateItemAggregates(rows);
  return { items: rows, count };
};

const getNearbyItems = async (
  { lat, lng, radiusKm = 10, categoryId, gender, condition, viewerUserId = null },
  page = 1,
  limit = 20
) => {
  if (!isValidCoordinatePair(lat, lng)) {
    throw ApiError.badRequest('Valid latitude and longitude coordinates are required.');
  }
  const safeLat = Number(lat);
  const safeLng = Number(lng);
  const safeRadius = Number.isFinite(Number(radiusKm))
    ? Math.min(500, Math.max(0.5, Number(radiusKm)))
    : 10;

  const distanceLiteral = buildDistanceLiteral(safeLat, safeLng, false);
  const offset = (page - 1) * limit;

  const baseWhere = await buildCatalogWhere({
    categoryId,
    gender,
    condition,
    viewerUserId,
    excludeUserId: viewerUserId || undefined,
  });

  const finalWhere = {
    [Op.and]: [
      baseWhere,
      buildBoundingBoxCondition(safeLat, safeLng, safeRadius),
      sequelize.where(distanceLiteral, { [Op.lte]: safeRadius }),
    ],
  };

  const { rows, count } = await ClothingItem.findAndCountAll({
    where: finalWhere,
    attributes: {
      include: [[distanceLiteral, 'distanceKm']],
    },
    include: [
      buildOwnerInclude({ requireActive: true, requireShowDistance: true }),
      { model: Category, as: 'category' },
      { model: ClothingImage, as: 'images', separate: true, order: [['orderIndex', 'ASC']] },
    ],
    order: [
      [distanceLiteral, 'ASC'],
      ['createdAt', 'DESC'],
    ],
    limit,
    offset,
    distinct: true,
    subQuery: false,
  });

  await hydrateItemAggregates(rows);
  return { items: rows, count };
};

const getUserItems = async (
  ownerId,
  page = 1,
  limit = 20,
  includeAllStatuses = false,
  viewerUserId = null
) => {
  if (viewerUserId && viewerUserId !== ownerId) {
    const blocked = await areUsersBlocked(viewerUserId, ownerId);
    if (blocked) {
      return { items: [], count: 0 };
    }
  }

  const offset = (page - 1) * limit;
  const where = { userId: ownerId };
  if (!includeAllStatuses) {
    where.isAvailable = true;
    where.status = 'available';
  }

  const { rows, count } = await ClothingItem.findAndCountAll({
    where,
    include: includeOwnerAndImages,
    order: [['createdAt', 'DESC']],
    limit,
    offset,
    distinct: true,
  });
  await hydrateItemAggregates(rows);
  return { items: rows, count };
};

const addImages = async (itemId, userId, files) => {
  const item = await ClothingItem.findByPk(itemId, {
    include: [{ model: ClothingImage, as: 'images' }],
  });
  if (!item) throw ApiError.notFound('Item not found.');
  if (item.userId !== userId) throw ApiError.forbidden('You do not own this item.');

  if (!files || files.length === 0) {
    throw ApiError.badRequest('No files uploaded.');
  }
  const existingCount = item.images?.length || 0;
  const max = require('../config/env').upload.maxImagesPerItem;
  if (existingCount + files.length > max) {
    throw ApiError.badRequest(`Maximum ${max} images per item.`);
  }

  const uploaded = await cloudinaryService.uploadMultiple(files);
  const records = uploaded.map((u, idx) => ({
    itemId,
    url: u.url,
    publicId: u.publicId,
    isPrimary: existingCount === 0 && idx === 0,
    orderIndex: existingCount + idx,
  }));
  await ClothingImage.bulkCreate(records);
  return getItemById(itemId, userId);
};

const deleteImage = async (itemId, imageId, userId) => {
  const image = await ClothingImage.findOne({
    where: { id: imageId, itemId },
    include: [{ model: ClothingItem, as: 'item' }],
  });
  if (!image) throw ApiError.notFound('Image not found.');
  if (image.item.userId !== userId) throw ApiError.forbidden('Not allowed.');

  if (image.publicId) {
    await cloudinaryService.deleteImage(image.publicId);
  }
  await image.destroy();

  if (image.isPrimary) {
    const next = await ClothingImage.findOne({
      where: { itemId },
      order: [['orderIndex', 'ASC']],
    });
    if (next) await next.update({ isPrimary: true });
  }
  return true;
};

const setPrimaryImage = async (itemId, imageId, userId) => {
  const item = await ClothingItem.findByPk(itemId);
  if (!item) throw ApiError.notFound('Item not found.');
  if (item.userId !== userId) throw ApiError.forbidden('Not allowed.');

  await ClothingImage.update({ isPrimary: false }, { where: { itemId } });
  const [count] = await ClothingImage.update(
    { isPrimary: true },
    { where: { id: imageId, itemId } }
  );
  if (!count) throw ApiError.notFound('Image not found.');
  return getItemById(itemId, userId);
};

const deleteItemsFully = async (itemIds, externalTransaction = null) => {
  if (!itemIds) return 0;
  const ids = (Array.isArray(itemIds) ? itemIds : [itemIds]).filter(Boolean);
  if (ids.length === 0) return 0;

  const executeDeletion = async (t) => {
    const items = await ClothingItem.findAll({
      where: { id: { [Op.in]: ids } },
      include: [{ model: ClothingImage, as: 'images' }],
      transaction: t,
    });

    if (items.length === 0) return 0;
    const actualIds = items.map((i) => i.id);

    for (const item of items) {
      if (item.images && item.images.length > 0) {
        for (const img of item.images) {
          if (img.publicId) {
            cloudinaryService.deleteImage(img.publicId).catch((err) =>
              logger.warn(`[ITEM] Cloudinary delete error for ${img.publicId}: ${err.message}`)
            );
          }
        }
      }
    }

    const models = sequelize.models;
    if (models.SavedItem) {
      await models.SavedItem.destroy({ where: { itemId: { [Op.in]: actualIds } }, transaction: t });
    }
    if (models.Recommendation) {
      await models.Recommendation.destroy({ where: { itemId: { [Op.in]: actualIds } }, transaction: t });
    }
    if (models.Report) {
      await models.Report.update(
        { reportedItemId: null },
        { where: { reportedItemId: { [Op.in]: actualIds } }, transaction: t }
      );
    }
    if (models.SwapRequest) {
      await models.SwapRequest.update(
        { senderItemId: null },
        { where: { senderItemId: { [Op.in]: actualIds } }, transaction: t }
      );
      await models.SwapRequest.update(
        { receiverItemId: null },
        { where: { receiverItemId: { [Op.in]: actualIds } }, transaction: t }
      );
    }
    if (models.ClothingImage) {
      await models.ClothingImage.destroy({ where: { itemId: { [Op.in]: actualIds } }, transaction: t });
    }
    if (models.ItemFeatures) {
      await models.ItemFeatures.destroy({ where: { itemId: { [Op.in]: actualIds } }, transaction: t });
    }

    const deletedCount = await ClothingItem.destroy({
      where: { id: { [Op.in]: actualIds } },
      transaction: t,
    });

    logger.info(`[ITEM] Fully deleted ${deletedCount} items from database: [${actualIds.join(', ')}]`);
    return deletedCount;
  };

  if (externalTransaction) {
    return executeDeletion(externalTransaction);
  } else {
    return sequelize.transaction(executeDeletion);
  }
};

module.exports = {
  createItem,
  getItemById,
  incrementView,
  updateItem,
  deleteItem,
  deleteItemsFully,
  listItems,
  getNearbyItems,
  getUserItems,
  addImages,
  deleteImage,
  setPrimaryImage,
};
