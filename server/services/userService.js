'use strict';

const { Op } = require('sequelize');
const {
  User,
  UserPreferences,
  UserInterests,
  UserSession,
  Device,
  Address,
  Category,
  Review,
  ClothingItem,
  ClothingImage,
  BlockedUser,
  Recommendation,
  sequelize,
} = require('../models');
const ApiError = require('../utils/ApiError');
const { areUsersBlocked } = require('../utils/blockFilter');

const getProfile = async (userId) => {
  const user = await User.findByPk(userId, {
    include: [
      { model: UserPreferences, as: 'preferences' },
      { model: Address, as: 'addresses' },
      { model: Category, as: 'interests', through: { attributes: [] } },
    ],
  });
  if (!user) throw ApiError.notFound('User not found.');

  const json = user.toJSON();
  if (json.preferences) {
    json.preferences = formatPreferencesJson(json.preferences);
  }
  const stats = await getStats(userId);
  return { ...json, stats };
};

const getPublicProfile = async (userId, viewerUserId = null) => {
  if (viewerUserId && viewerUserId !== userId) {
    const blocked = await areUsersBlocked(viewerUserId, userId);
    if (blocked) {
      throw ApiError.notFound('User not found.');
    }
  }

  const user = await User.findByPk(userId, {
    attributes: [
      'id',
      'name',
      'profileImage',
      'bio',
      'gender',
      'location',
      'latitude',
      'longitude',
      'isProfilePublic',
      'showDistance',
      'isVerified',
      'status',
      'createdAt',
    ],
  });
  if (!user || user.status !== 'active') {
    throw ApiError.notFound('User not found.');
  }

  const raw = user.toJSON();
  if (!raw.isProfilePublic && viewerUserId !== userId) {
    return {
      id: raw.id,
      name: raw.name,
      profileImage: raw.profileImage,
      isProfilePublic: false,
      isVerified: raw.isVerified,
      createdAt: raw.createdAt,
    };
  }

  if (!raw.showDistance && viewerUserId !== userId) {
    delete raw.latitude;
    delete raw.longitude;
  }

  const stats = await getStats(userId);
  return { ...raw, stats };
};

const getStats = async (userId) => {
  const [itemCount, reviewAgg, swapsCompleted] = await Promise.all([
    ClothingItem.count({ where: { userId, isAvailable: true, status: 'available' } }),
    Review.findOne({
      where: { revieweeId: userId },
      attributes: [
        [sequelize.fn('AVG', sequelize.col('rating')), 'avgRating'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'reviewCount'],
      ],
      raw: true,
    }),
    ClothingItem.count({ where: { userId, status: 'swapped' } }),
  ]);

  return {
    activeListings: itemCount,
    completedSwaps: swapsCompleted,
    avgRating: reviewAgg?.avgRating ? Number(parseFloat(reviewAgg.avgRating).toFixed(2)) : null,
    reviewCount: reviewAgg?.reviewCount ? parseInt(reviewAgg.reviewCount, 10) : 0,
  };
};

const updateProfile = async (userId, updates) => {
  const allowed = [
    'name',
    'bio',
    'phone',
    'gender',
    'profileImage',
    'dateOfBirth',
    'location',
    'address',
    'latitude',
    'longitude',
    'locationSource',
  ];
  const data = {};
  allowed.forEach((k) => {
    if (updates[k] !== undefined) data[k] = updates[k];
  });

  if (data.latitude !== undefined || data.longitude !== undefined) {
    if (data.latitude === null || data.longitude === null) {
      data.latitude = null;
      data.longitude = null;
    } else {
      const nLat = Number(data.latitude);
      const nLng = Number(data.longitude);
      if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
        throw ApiError.badRequest('Valid latitude and longitude pair is required.');
      }
      data.latitude = nLat;
      data.longitude = nLng;
    }
  }

  const user = await User.findByPk(userId);
  if (!user) throw ApiError.notFound('User not found.');
  await user.update(data);
  return getProfile(userId);
};

const formatPreferencesJson = (jsonOrInstance) => {
  if (!jsonOrInstance) return null;
  const raw = typeof jsonOrInstance.toJSON === 'function' ? jsonOrInstance.toJSON() : jsonOrInstance;
  const out = { ...raw };
  ['preferredSizes', 'preferredColors', 'preferredStyles', 'preferredCategories'].forEach((k) => {
    if (out[k]) {
      try {
        out[k] = typeof out[k] === 'string' ? JSON.parse(out[k]) : out[k];
      } catch (_) {
        out[k] = [];
      }
    } else {
      out[k] = [];
    }
  });
  return out;
};

const parsePreferences = (preferences) => formatPreferencesJson(preferences);

const buildPreferencesPatch = (prefs = {}) => {
  const data = {};
  if (prefs.preferredGender !== undefined) data.preferredGender = prefs.preferredGender;
  if (prefs.preferredCondition !== undefined) data.preferredCondition = prefs.preferredCondition;
  if (prefs.preferredRadiusKm !== undefined) data.preferredRadiusKm = prefs.preferredRadiusKm;
  if (prefs.preferredSizes !== undefined) {
    data.preferredSizes = Array.isArray(prefs.preferredSizes)
      ? JSON.stringify(prefs.preferredSizes)
      : prefs.preferredSizes;
  }
  if (prefs.preferredColors !== undefined) {
    data.preferredColors = Array.isArray(prefs.preferredColors)
      ? JSON.stringify(prefs.preferredColors)
      : prefs.preferredColors;
  }
  if (prefs.preferredStyles !== undefined) {
    data.preferredStyles = Array.isArray(prefs.preferredStyles)
      ? JSON.stringify(prefs.preferredStyles)
      : prefs.preferredStyles;
  }
  if (prefs.preferredCategories !== undefined) {
    data.preferredCategories = Array.isArray(prefs.preferredCategories)
      ? JSON.stringify(prefs.preferredCategories)
      : prefs.preferredCategories;
  }
  return data;
};

const updatePreferences = async (userId, prefs) => {
  let preferences = await UserPreferences.findOne({ where: { userId } });
  if (!preferences) {
    preferences = await UserPreferences.create({ userId });
  }

  const data = buildPreferencesPatch(prefs);
  await preferences.update(data);

  if (Array.isArray(prefs.preferredCategories)) {
    const numericCategoryIds = Array.from(
      new Set(
        prefs.preferredCategories
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0)
      )
    );
    await UserInterests.destroy({ where: { userId } });
    if (numericCategoryIds.length > 0) {
      const validCats = await Category.findAll({
        where: { id: { [Op.in]: numericCategoryIds } },
        attributes: ['id'],
      });
      if (validCats.length > 0) {
        await UserInterests.bulkCreate(
          validCats.map((c) => ({ userId, categoryId: c.id })),
          { ignoreDuplicates: true }
        );
      }
    }
  }

  // Invalidate cached recommendations so updated interests take effect immediately
  await Recommendation.destroy({ where: { userId } }).catch(() => {});

  return parsePreferences(preferences);
};

const getPreferences = async (userId) => {
  const preferences = await UserPreferences.findOne({ where: { userId } });
  if (!preferences) return null;
  return parsePreferences(preferences);
};

const completeOnboarding = async (userId, payload = {}) => {
  return sequelize.transaction(async (t) => {
    const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!user) throw ApiError.notFound('User not found.');

    let preferences = await UserPreferences.findOne({ where: { userId }, transaction: t });
    if (!preferences) {
      preferences = await UserPreferences.create({ userId }, { transaction: t });
    }

    const prefPatch = buildPreferencesPatch(payload);
    if (Object.keys(prefPatch).length > 0) {
      await preferences.update(prefPatch, { transaction: t });
    }

    if (Array.isArray(payload.preferredCategories)) {
      const numericCategoryIds = Array.from(
        new Set(
          payload.preferredCategories
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n > 0)
        )
      );
      if (numericCategoryIds.length > 0) {
        const validCats = await Category.findAll({
          where: { id: { [Op.in]: numericCategoryIds } },
          attributes: ['id'],
          transaction: t,
        });
        await UserInterests.destroy({ where: { userId }, transaction: t });
        if (validCats.length > 0) {
          await UserInterests.bulkCreate(
            validCats.map((c) => ({ userId, categoryId: c.id })),
            { transaction: t, ignoreDuplicates: true }
          );
        }
      }
    }

    const userPatch = { onboardingCompleted: true };
    if (payload.location !== undefined) userPatch.location = payload.location;
    if (payload.latitude !== undefined && payload.longitude !== undefined && payload.latitude !== null && payload.longitude !== null) {
      userPatch.latitude = Number(payload.latitude);
      userPatch.longitude = Number(payload.longitude);
      userPatch.locationSource = payload.locationSource || 'gps';
    } else if (payload.locationSource) {
      userPatch.locationSource = payload.locationSource;
    } else if (payload.location) {
      userPatch.locationSource = 'manual';
    }
    await user.update(userPatch, { transaction: t });

    return {
      user: user.toJSON(),
      preferences: parsePreferences(preferences),
    };
  });
};

const getPrivacySettings = async (userId) => {
  const user = await User.findByPk(userId, {
    attributes: ['id', 'isProfilePublic', 'showDistance', 'readReceipts'],
  });
  if (!user) throw ApiError.notFound('User not found.');
  return {
    isProfilePublic: Boolean(user.isProfilePublic),
    showDistance: Boolean(user.showDistance),
    readReceipts: Boolean(user.readReceipts),
  };
};

const updatePrivacySettings = async (userId, updates = {}) => {
  const user = await User.findByPk(userId);
  if (!user) throw ApiError.notFound('User not found.');

  const data = {};
  if (updates.isProfilePublic !== undefined) data.isProfilePublic = Boolean(updates.isProfilePublic);
  if (updates.showDistance !== undefined) data.showDistance = Boolean(updates.showDistance);
  if (updates.readReceipts !== undefined) data.readReceipts = Boolean(updates.readReceipts);

  await user.update(data);
  return {
    isProfilePublic: Boolean(user.isProfilePublic),
    showDistance: Boolean(user.showDistance),
    readReceipts: Boolean(user.readReceipts),
  };
};

const deleteAccount = async (userId, { password } = {}) => {
  return sequelize.transaction(async (t) => {
    const user = await User.scope('withPassword').findByPk(userId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!user) throw ApiError.notFound('User not found.');

    if (user.password) {
      if (!password) {
        throw ApiError.badRequest('Password confirmation is required to delete your account.');
      }
      const valid = await user.comparePassword(password);
      if (!valid) {
        throw ApiError.unauthorized('Incorrect password.');
      }
    }

    const now = new Date();
    const anonymizedEmail = `deleted_${user.id}_${Date.now()}@deleted.local`;

    // Soft-deactivate & anonymize PII while preserving swap/review/dispute audit records
    await user.update(
      {
        name: 'Deleted User',
        email: anonymizedEmail,
        password: null,
        googleId: null,
        phone: null,
        profileImage: null,
        bio: null,
        address: null,
        location: null,
        latitude: null,
        longitude: null,
        dateOfBirth: null,
        isVerified: false,
        verificationToken: null,
        verificationExpires: null,
        otpCode: null,
        otpExpires: null,
        resetToken: null,
        resetExpires: null,
        resetAttempts: 0,
        status: 'blocked',
        isProfilePublic: false,
        showDistance: false,
      },
      { transaction: t }
    );

    await UserSession.update(
      { revokedAt: now },
      { where: { userId: user.id, revokedAt: null }, transaction: t }
    );

    await ClothingItem.update(
      { isAvailable: false, status: 'unavailable' },
      { where: { userId: user.id, status: { [Op.ne]: 'swapped' } }, transaction: t }
    );

    return true;
  }).then(async () => {
    await Device.update(
      { userId: null, accountNotificationsEnabled: false, isActive: false },
      { where: { userId } }
    ).catch(() => {});
    return true;
  });
};

const blockUser = async (blockerId, blockedId, reason = null) => {
  if (blockerId === blockedId) {
    throw ApiError.badRequest('You cannot block yourself.');
  }

  const target = await User.findByPk(blockedId, { attributes: ['id', 'name', 'status'] });
  if (!target) throw ApiError.notFound('User not found.');

  const [record, created] = await BlockedUser.findOrCreate({
    where: { blockerId, blockedId },
    defaults: { blockerId, blockedId, reason: reason || null },
  });

  if (!created && reason !== null && reason !== undefined) {
    await record.update({ reason });
  }

  return record;
};

const unblockUser = async (blockerId, blockedId) => {
  const deleted = await BlockedUser.destroy({
    where: { blockerId, blockedId },
  });
  if (!deleted) {
    throw ApiError.notFound('User is not in your block list.');
  }
  return true;
};

const listBlockedUsers = async (blockerId) => {
  const rows = await BlockedUser.findAll({
    where: { blockerId },
    include: [
      {
        model: User,
        as: 'blocked',
        attributes: ['id', 'name', 'profileImage'],
      },
    ],
    order: [['createdAt', 'DESC']],
  });
  return rows.map((row) => ({
    id: row.id,
    blockedUserId: row.blockedId,
    reason: row.reason,
    createdAt: row.createdAt,
    user: row.blocked || null,
  }));
};

const getUserItems = async (userId, page = 1, limit = 20) => {
  const offset = (page - 1) * limit;
  const { rows, count } = await ClothingItem.findAndCountAll({
    where: { userId },
    include: [{ model: ClothingImage, as: 'images' }],
    order: [['createdAt', 'DESC']],
    limit,
    offset,
  });
  return { items: rows, count };
};

const addAddress = async (userId, addressData) => {
  if (addressData.isDefault) {
    await Address.update({ isDefault: false }, { where: { userId } });
  }
  return Address.create({ ...addressData, userId });
};

const listAddresses = async (userId) =>
  Address.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });

const deleteAddress = async (addressId, userId) => {
  const addr = await Address.findOne({ where: { id: addressId, userId } });
  if (!addr) throw ApiError.notFound('Address not found.');
  await addr.destroy();
  return true;
};

module.exports = {
  getProfile,
  getPublicProfile,
  getStats,
  updateProfile,
  updatePreferences,
  getPreferences,
  completeOnboarding,
  getPrivacySettings,
  updatePrivacySettings,
  deleteAccount,
  blockUser,
  unblockUser,
  listBlockedUsers,
  getUserItems,
  addAddress,
  listAddresses,
  deleteAddress,
};
