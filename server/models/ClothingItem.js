'use strict';

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ClothingItem = sequelize.define(
    'ClothingItem',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      userId: { type: DataTypes.INTEGER, allowNull: false, field: 'user_id' },
      categoryId: { type: DataTypes.INTEGER, allowNull: false, field: 'category_id' },
      title: { type: DataTypes.STRING(150), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      brand: { type: DataTypes.STRING(100), allowNull: true },
      size: { type: DataTypes.STRING(50), allowNull: false },
      gender: { type: DataTypes.ENUM('male', 'female', 'unisex'), allowNull: false },
      condition: {
        type: DataTypes.ENUM('new', 'like_new', 'good', 'fair'),
        allowNull: false,
      },
      color: { type: DataTypes.STRING(50), allowNull: false, defaultValue: 'Other' },
      sleeveLength: {
        type: DataTypes.ENUM('short', 'half', 'long'),
        defaultValue: 'short',
        allowNull: false,
        field: 'sleeve_length',
      },
      pattern: {
        type: DataTypes.ENUM('plain', 'embroidered', 'floral', 'printed', 'checked'),
        defaultValue: 'plain',
        allowNull: false,
      },
      occasion: {
        type: DataTypes.ENUM('party', 'wedding', 'sports', 'formal', 'casual'),
        defaultValue: 'casual',
        allowNull: false,
      },
      season: {
        type: DataTypes.ENUM('summer', 'winter', 'undefined'),
        defaultValue: 'undefined',
        allowNull: false,
      },
      productType: { type: DataTypes.STRING(80), allowNull: true, field: 'product_type' },
      department: { type: DataTypes.STRING(80), allowNull: true },
      style: { type: DataTypes.STRING(80), allowNull: true },
      fit: { type: DataTypes.STRING(80), allowNull: true },
      neckline: { type: DataTypes.STRING(80), allowNull: true },
      length: { type: DataTypes.STRING(80), allowNull: true },
      pieceCount: { type: DataTypes.STRING(80), allowNull: true, field: 'piece_count' },
      location: { type: DataTypes.STRING(150), allowNull: true, defaultValue: 'Islamabad' },
      latitude: { type: DataTypes.DECIMAL(10, 8), allowNull: true },
      longitude: { type: DataTypes.DECIMAL(11, 8), allowNull: true },
      isAvailable: { type: DataTypes.BOOLEAN, defaultValue: true, field: 'is_available' },
      status: {
        type: DataTypes.ENUM('available', 'pending', 'swapped', 'unavailable'),
        defaultValue: 'available',
        allowNull: false,
      },
      viewCount: { type: DataTypes.INTEGER, defaultValue: 0, field: 'view_count' },
    },
    {
      tableName: 'clothing_items',
      indexes: [
        { fields: ['user_id'] },
        { fields: ['category_id'] },
        { fields: ['is_available'] },
        { fields: ['status'] },
        { fields: ['gender'] },
        { fields: ['condition'] },
        { fields: ['location'] },
        { fields: ['sleeve_length'] },
        { fields: ['pattern'] },
        { fields: ['occasion'] },
        { fields: ['season'] },
        { fields: ['latitude', 'longitude'], name: 'clothing_items_coords_idx' },
        { fields: ['is_available', 'status', 'created_at'], name: 'clothing_items_avail_status_created_idx' },
      ],
    }
  );

  ClothingItem.associate = (models) => {
    ClothingItem.belongsTo(models.User, { foreignKey: 'userId', as: 'owner' });
    ClothingItem.belongsTo(models.Category, { foreignKey: 'categoryId', as: 'category' });
    ClothingItem.hasMany(models.ClothingImage, {
      foreignKey: 'itemId',
      as: 'images',
      onDelete: 'CASCADE',
    });
    ClothingItem.hasOne(models.ItemFeatures, {
      foreignKey: 'itemId',
      as: 'features',
      onDelete: 'CASCADE',
    });
    ClothingItem.hasMany(models.SwapRequest, {
      foreignKey: 'senderItemId',
      as: 'offeredInSwaps',
    });
    ClothingItem.hasMany(models.SwapRequest, {
      foreignKey: 'receiverItemId',
      as: 'requestedInSwaps',
    });
    ClothingItem.belongsToMany(models.User, {
      through: models.SavedItem,
      foreignKey: 'itemId',
      otherKey: 'userId',
      as: 'savedByUsers',
    });
    ClothingItem.hasMany(models.Report, { foreignKey: 'reportedItemId', as: 'reports' });
  };

  return ClothingItem;
};
