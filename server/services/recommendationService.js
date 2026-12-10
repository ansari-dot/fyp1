'use strict';

/**
 * Recommendation Service – Node.js-only fallback implementation.
 *
 * The architecture document describes a FastAPI microservice that handles
 * EfficientNet-B0 + DistilBERT + cosine similarity. Since the user requested
 * a Node-only backend, this service implements a content-based ranker driven
 * entirely by tabular fields and (optional) JSON-encoded feature vectors
 * stored in `item_features.image_vector` / `text_vector`.
 *
 * It also exposes a `callFastAPIRecommend` hook that, when the FastAPI URL
 * is reachable, defers to the AI microservice (kept for future integration).
 */

const { Op } = require('sequelize');
const {
  ClothingItem,
  ClothingImage,
  Category,
  User,
  ItemFeatures,
  UserPreferences,
  UserInterests,
  Recommendation,
  SavedItem,
  SwapRequest,
  sequelize,
} = require('../models');
const env = require('../config/env');
const { getBlockedPeerIds } = require('../utils/blockFilter');
const memoryCache = require('../utils/memoryCache');
const logger = require('../utils/logger');

const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

const safeParseVector = (str) => {
  if (!str) return null;
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
};

const parseList = (str) => {
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
};

const includeForItem = [
  { model: ClothingImage, as: 'images' },
  { model: Category, as: 'category' },
  {
    model: User,
    as: 'owner',
    attributes: ['id', 'name', 'profileImage', 'location'],
    where: { status: 'active' },
    required: true,
  },
];

const callFastAPIRecommend = async (_userId, _limit) => {
  if (!env.fastapi.url) return null;
  // Stub – future integration. Returning null so the Node fallback is used.
  return null;
};

const generateRecommendations = async (userId, limit = 20) => {
  const remote = await callFastAPIRecommend(userId, limit).catch(() => null);
  if (remote) return remote;

  const blockedPeerIds = await getBlockedPeerIds(userId);
  const excludedIds = Array.from(new Set([userId, ...blockedPeerIds]));

  const [user, prefs, userInterests, savedItems, recentSwaps] = await Promise.all([
    User.findByPk(userId, { attributes: ['id'] }),
    UserPreferences.findOne({ where: { userId } }),
    UserInterests.findAll({ where: { userId }, attributes: ['categoryId'] }),
    SavedItem.findAll({ where: { userId }, attributes: ['itemId'], limit: 100 }),
    SwapRequest.findAll({
      where: { [Op.or]: [{ senderId: userId }, { receiverId: userId }] },
      attributes: ['senderItemId', 'receiverItemId'],
      limit: 50,
    }),
  ]);

  if (!user) return [];

  const preferredGender = prefs?.preferredGender || 'any';
  const preferredCondition = prefs?.preferredCondition || 'any';
  const preferredSizes = parseList(prefs?.preferredSizes);
  const preferredColors = parseList(prefs?.preferredColors);
  const preferredStyles = parseList(prefs?.preferredStyles).map((s) => String(s).toLowerCase());
  const rawCategoryIds = parseList(prefs?.preferredCategories)
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
  const interestCategoryIds = userInterests.map((ui) => Number(ui.categoryId)).filter((n) => n > 0);
  const preferredCategoryIds = Array.from(new Set([...rawCategoryIds, ...interestCategoryIds]));

  let expandedCategorySet = new Set(preferredCategoryIds);
  if (preferredCategoryIds.length > 0) {
    const childCats = await Category.findAll({
      where: { parentId: { [Op.in]: preferredCategoryIds } },
      attributes: ['id'],
    });
    childCats.forEach((c) => expandedCategorySet.add(Number(c.id)));
  }

  // Build user vector by averaging feature vectors of saved + own swap items
  const interestItemIds = new Set();
  savedItems.forEach((s) => interestItemIds.add(s.itemId));
  recentSwaps.forEach((s) => {
    if (s.senderItemId) interestItemIds.add(s.senderItemId);
    if (s.receiverItemId) interestItemIds.add(s.receiverItemId);
  });

  let userImageVector = null;
  if (interestItemIds.size > 0) {
    const features = await ItemFeatures.findAll({
      where: { itemId: { [Op.in]: Array.from(interestItemIds) } },
      attributes: ['imageVector'],
    });
    const vectors = features.map((f) => safeParseVector(f.imageVector)).filter(Boolean);
    if (vectors.length) {
      const len = vectors[0].length;
      const avg = new Array(len).fill(0);
      vectors.forEach((v) => v.forEach((val, i) => (avg[i] += val)));
      for (let i = 0; i < len; i++) avg[i] /= vectors.length;
      userImageVector = avg;
    }
  }

  // Push structured preference filters into SQL WHERE to avoid loading 500 unmatching items
  const baseWhere = {
    isAvailable: true,
    status: 'available',
    userId: { [Op.notIn]: excludedIds },
  };
  const sqlWhere = { ...baseWhere };
  if (preferredGender !== 'any') {
    sqlWhere.gender = { [Op.in]: [preferredGender, 'unisex'] };
  }
  if (preferredCondition !== 'any') {
    sqlWhere.condition = preferredCondition;
  }
  if (expandedCategorySet.size > 0) {
    sqlWhere.categoryId = { [Op.in]: Array.from(expandedCategorySet) };
  }

  const candidateInclude = [
    ...includeForItem,
    ...(userImageVector
      ? [{ model: ItemFeatures, as: 'features', attributes: ['imageVector'] }]
      : []),
  ];

  let allItems = await ClothingItem.findAll({
    where: sqlWhere,
    include: candidateInclude,
    limit: 150,
    order: [['createdAt', 'DESC']],
  });

  // Fallback to unfiltered catalog if strict SQL preference filter yields 0 items
  if (allItems.length === 0 && (preferredGender !== 'any' || preferredCondition !== 'any' || expandedCategorySet.size > 0)) {
    allItems = await ClothingItem.findAll({
      where: baseWhere,
      include: candidateInclude,
      limit: 100,
      order: [['createdAt', 'DESC']],
    });
  }

  const hasExplicitPrefs =
    preferredCategoryIds.length > 0 ||
    preferredStyles.length > 0 ||
    preferredSizes.length > 0 ||
    preferredColors.length > 0 ||
    preferredGender !== 'any' ||
    preferredCondition !== 'any';

  const candidateItems = hasExplicitPrefs && allItems.length > 0
    ? allItems.filter((item) => {
        if (
          expandedCategorySet.size === 0 &&
          (preferredSizes.length > 0 || preferredColors.length > 0 || preferredStyles.length > 0)
        ) {
          const matchesSize = preferredSizes.length > 0 && preferredSizes.includes(item.size);
          const matchesColor =
            preferredColors.length > 0 &&
            item.color &&
            preferredColors.some((c) => item.color.toLowerCase().includes(String(c).toLowerCase()));
          const text = `${item.title || ''} ${item.description || ''} ${item.occasion || ''} ${item.pattern || ''}`.toLowerCase();
          const matchesStyle =
            preferredStyles.length > 0 && preferredStyles.some((st) => st && text.includes(st));
          if (!matchesSize && !matchesColor && !matchesStyle) {
            return false;
          }
        }
        return true;
      })
    : allItems;

  const finalCandidates = candidateItems.length > 0 ? candidateItems : allItems;

  const scored = finalCandidates.map((item) => {
    let score = 0.0;
    const reasons = [];

    if (preferredGender !== 'any' && item.gender === preferredGender) {
      score += 0.15;
      reasons.push(`gender:${preferredGender}`);
    } else if (preferredGender === 'any' || item.gender === 'unisex') {
      score += 0.05;
    }

    if (preferredCondition !== 'any' && item.condition === preferredCondition) {
      score += 0.1;
      reasons.push(`condition:${preferredCondition}`);
    }

    if (preferredSizes.length && preferredSizes.includes(item.size)) {
      score += 0.15;
      reasons.push(`size:${item.size}`);
    }

    if (preferredColors.length && item.color && preferredColors.some((c) => item.color.toLowerCase().includes(String(c).toLowerCase()))) {
      score += 0.1;
      reasons.push(`color:${item.color}`);
    }

    if (expandedCategorySet.size && expandedCategorySet.has(Number(item.categoryId))) {
      score += 0.2;
      reasons.push(`category:${item.category?.name || item.categoryId}`);
    }

    if (preferredStyles.length) {
      const text = `${item.title || ''} ${item.description || ''} ${item.occasion || ''} ${item.pattern || ''}`.toLowerCase();
      if (preferredStyles.some((st) => st && text.includes(st))) {
        score += 0.1;
        reasons.push('style_match');
      }
    }

    if (userImageVector && item.features?.imageVector) {
      const itemVec = safeParseVector(item.features.imageVector);
      if (itemVec) {
        const sim = cosineSimilarity(userImageVector, itemVec);
        score += sim * 0.4;
        if (sim > 0.4) reasons.push(`visual_similarity:${sim.toFixed(2)}`);
      }
    }

    // Freshness boost
    const daysOld = (Date.now() - new Date(item.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysOld < 7) score += 0.05;

    // Slight popularity boost
    if (item.viewCount > 10) score += Math.min(0.05, item.viewCount / 1000);

    return {
      item,
      score: Math.max(0, Math.min(1, score)),
      reason: reasons.slice(0, 3).join(', ') || 'general_match',
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
};

const getRecommendations = async (userId, limit = 20, refresh = false) => {
  const cacheKey = `recs:${userId}:${limit}`;
  if (refresh) {
    memoryCache.delPrefix(`recs:${userId}:`);
  } else {
    const memCached = memoryCache.get(cacheKey);
    if (memCached !== undefined) return memCached;
  }

  const blockedPeerIds = new Set(await getBlockedPeerIds(userId));

  const recent = await Recommendation.findAll({
    where: {
      userId,
      generatedAt: { [Op.gt]: new Date(Date.now() - 60 * 60 * 1000) }, // 1h cache
    },
    order: [['score', 'DESC']],
    limit,
    include: [
      {
        model: ClothingItem,
        as: 'item',
        include: includeForItem,
        where: { isAvailable: true, status: 'available' },
        required: true,
      },
    ],
  });

  const filteredRecent = recent.filter(
    (r) => r.item && r.item.userId !== userId && !blockedPeerIds.has(r.item.userId)
  );

  if (filteredRecent.length > 0 && !refresh) {
    const mapped = filteredRecent.map((r) => ({
      item: r.item,
      score: parseFloat(r.score),
      reason: r.reason,
    }));
    memoryCache.set(cacheKey, mapped, 2 * 60 * 1000);
    return mapped;
  }

  const fresh = await generateRecommendations(userId, limit);
  memoryCache.set(cacheKey, fresh, 2 * 60 * 1000);

  // Persist
  try {
    await sequelize.transaction(async (t) => {
      await Recommendation.destroy({ where: { userId }, transaction: t });
      if (fresh.length) {
        await Recommendation.bulkCreate(
          fresh.map((r) => ({
            userId,
            itemId: r.item.id,
            score: r.score,
            reason: r.reason,
            generatedAt: new Date(),
          })),
          { transaction: t, ignoreDuplicates: true }
        );
      }
    });
  } catch (err) {
    logger.warn(`Recommendation cache persist failed: ${err.message}`);
  }

  return fresh;
};

module.exports = { getRecommendations, generateRecommendations, callFastAPIRecommend };
