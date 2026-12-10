'use strict';

/**
 * Visual search: photo -> AI Engine attributes -> matching catalogue items.
 *
 * Flow (same as the mobile "Analyze with AI" path):
 *   web client --(multipart image)--> Node (this class)
 *   Node --(aiEngineService.analyzeItemImage)--> Python AI Engine /v1/predict
 *   Node --(itemService.listItems)--> MySQL, ranked by attribute overlap
 */

const aiEngineService = require('./aiEngineService');
const itemService = require('./itemService');
const { Category } = require('../models');

// Points per attribute (sums to 100). Category and colour also give partial
// points for a related category / a close shade.
const WEIGHTS = {
  category: 40,
  color: 25,
  gender: 15,
  pattern: 10,
  sleeveLength: 5,
  occasion: 5,
};
const PARTIAL = { similarCategory: 25, similarColor: 15 };

// Catalogue categories that hold the same kind of garment (old and new names).
const CATEGORY_FAMILIES = [
  /t ?shirt|\btees?\b|\btops?\b|shirt|blouse|kurta|tunic|polo|sweater|hoodie/,
  /jean|pant|trouser|bottom|\bshorts?\b|skirt|shalwar|legging/,
  /jacket|coat|blazer|cardigan|outerwear|hoodie/,
  /dress|gown|frock|abaya|maxi/,
  /traditional|lehenga|lehnga|bridal|saree|sari|shalwar|kurta/,
  /\bsuits?\b|formal|blazer/,
  /activewear|sport|track|\bgym\b/,
  /\bsets?\b|co ?ord/,
];

// Close shades that count as a partial colour match.
const COLOR_FAMILY = {
  navy: 'blue',
  'sky blue': 'blue',
  maroon: 'red',
  burgundy: 'red',
  olive: 'green',
  cream: 'beige',
  'off white': 'white',
  gray: 'grey',
  charcoal: 'grey',
  mustard: 'yellow',
  gold: 'yellow',
  silver: 'grey',
};

const GENDER_TO_DB = { men: 'male', women: 'female', unisex: 'unisex' };

const lower = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
const words = (v) => lower(v).replace(/[_-]+/g, ' ');
// Singular forms of a garment name: "T-Shirts" and "t_shirt" both give "tshirt".
const stems = (v) => {
  const base = lower(v).replace(/[^a-z]/g, '');
  return base ? [base, base.replace(/s$/, ''), base.replace(/es$/, '')] : [];
};
const sameGarment = (a, b) => {
  const sa = stems(a);
  return stems(b).some((s) => sa.includes(s));
};
const colorTokens = (v) =>
  lower(v)
    .split(/,|\/|&|\band\b/)
    .map((t) => t.trim())
    .filter(Boolean);
const colorFamily = (c) => COLOR_FAMILY[c] || c;

class VisualSearchService {
  constructor({ ai = aiEngineService, items = itemService, categories = Category, candidateLimit = 60 } = {}) {
    this.ai = ai;
    this.items = items;
    this.categories = categories;
    this.candidateLimit = candidateLimit;
  }

  /**
   * Work out which catalogue categories count as the same garment (exact)
   * or the same kind of garment (related), from the AI's product type.
   */
  async resolveCategories(analysis) {
    const all = await this.categories.findAll({
      where: { isActive: true },
      attributes: ['id', 'name', 'parentId'],
      raw: true,
    });

    const exactIds = new Set();
    const aiCategoryId = Number(analysis.categoryId);
    if (Number.isFinite(aiCategoryId) && aiCategoryId > 0) exactIds.add(aiCategoryId);
    all.forEach((c) => {
      if (analysis.productType && sameGarment(c.name, analysis.productType)) exactIds.add(c.id);
    });

    const aiText = [analysis.productType, analysis.canonicalCategory, analysis.categoryName].map(words).join(' ');
    const families = CATEGORY_FAMILIES.filter((re) => re.test(aiText));
    const relatedIds = new Set(
      all.filter((c) => families.some((re) => re.test(words(c.name)))).map((c) => c.id)
    );
    exactIds.forEach((id) => relatedIds.delete(id));

    return { exactIds, relatedIds };
  }

  /** Convert the AI analysis (Title Case labels) into catalogue values. */
  async toQuery(analysis) {
    const { exactIds, relatedIds } = await this.resolveCategories(analysis);
    return {
      exactCategoryIds: [...exactIds],
      relatedCategoryIds: [...relatedIds],
      categoryName: analysis.categoryName || null,
      color: lower(analysis.color) || null,
      gender: GENDER_TO_DB[lower(analysis.gender)] || null,
      pattern: lower(analysis.pattern) || null,
      sleeveLength: lower(analysis.sleeveLength) || null,
      occasion: lower(analysis.occasion) || null,
    };
  }

  /** Items in a matching/related category or with the same colour are the candidates. */
  async findCandidates(query, viewerUserId) {
    const base = { viewerUserId };
    const lookups = [...query.exactCategoryIds, ...query.relatedCategoryIds].map((categoryId) => ({
      ...base,
      categoryId,
    }));
    if (query.color) lookups.push({ ...base, color: query.color });
    if (lookups.length === 0) return [];

    const results = await Promise.all(
      lookups.map((filters) => this.items.listItems(filters, 1, this.candidateLimit))
    );
    const byId = new Map();
    results.forEach(({ items }) => items.forEach((item) => byId.set(item.id, item)));
    return [...byId.values()];
  }

  /** Score one item against the query; returns 0-100 and which attributes matched. */
  score(item, query) {
    const matched = [];
    let earned = 0;

    const itemCategories = [item.categoryId, item.category?.parentId].filter(Boolean);
    if (itemCategories.some((id) => query.exactCategoryIds.includes(id))) {
      earned += WEIGHTS.category;
      matched.push('category');
    } else if (itemCategories.some((id) => query.relatedCategoryIds.includes(id))) {
      earned += PARTIAL.similarCategory;
      matched.push('similarCategory');
    }

    if (query.color) {
      const tokens = colorTokens(item.color);
      if (tokens.includes(query.color)) {
        earned += WEIGHTS.color;
        matched.push('color');
      } else if (tokens.some((t) => colorFamily(t) === colorFamily(query.color))) {
        earned += PARTIAL.similarColor;
        matched.push('similarColor');
      }
    }

    if (query.gender && (item.gender === query.gender || item.gender === 'unisex')) {
      earned += WEIGHTS.gender;
      matched.push('gender');
    }
    ['pattern', 'sleeveLength', 'occasion'].forEach((key) => {
      if (query[key] && item[key] === query[key]) {
        earned += WEIGHTS[key];
        matched.push(key);
      }
    });

    const hasCategory = query.exactCategoryIds.length + query.relatedCategoryIds.length > 0;
    const possible =
      (hasCategory ? WEIGHTS.category : 0) +
      ['color', 'gender', 'pattern', 'sleeveLength', 'occasion'].reduce(
        (sum, key) => sum + (query[key] ? WEIGHTS[key] : 0),
        0
      );
    return { matchScore: possible > 0 ? Math.round((earned / possible) * 100) : 0, matched };
  }

  /**
   * @param {Express.Multer.File} file  uploaded image (memory buffer)
   * @param {{ viewerUserId?: number, limit?: number }} options
   */
  async search(file, { viewerUserId = null, limit = 12 } = {}) {
    const analysis = await this.ai.analyzeItemImage(file);

    if (!analysis.isClothing || analysis.status === 'rejected') {
      return { analysis, query: null, results: [] };
    }

    const query = await this.toQuery(analysis);
    const candidates = await this.findCandidates(query, viewerUserId);

    const results = candidates
      .map((item) => ({ item: item.toJSON ? item.toJSON() : item, ...this.score(item, query) }))
      .filter((r) => r.matchScore > 0)
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, limit)
      .map(({ item, matchScore, matched }) => ({ ...item, matchScore, matched }));

    return { analysis, query, results };
  }
}

module.exports = new VisualSearchService();
module.exports.VisualSearchService = VisualSearchService;
