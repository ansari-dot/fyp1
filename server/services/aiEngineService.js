'use strict';

const env = require('../config/env');
const { Category } = require('../models');
const ApiError = require('../utils/ApiError');
const memoryCache = require('../utils/memoryCache');
const logger = require('../utils/logger');

const KNOWN_COLORS = [
  'Cream',
  'Black',
  'White',
  'Beige',
  'Blue',
  'Navy',
  'Red',
  'Maroon',
  'Green',
  'Olive',
  'Grey',
  'Brown',
  'Yellow',
  'Orange',
  'Pink',
  'Purple',
];

function mapGender(raw) {
  const v = String(raw || '').toLowerCase();
  if (!v || v === 'unknown' || v === 'not_applicable') return '';
  if (v.includes('women') || v.includes('female') || v.includes('girl')) return 'Women';
  if (v.includes('men') || v.includes('male') || v.includes('boy')) return 'Men';
  if (v.includes('unisex')) return 'Unisex';
  return '';
}

function mapColor(attrColor) {
  if (!attrColor) return '';
  const candidates = [
    attrColor.value && attrColor.value !== 'unknown' ? attrColor.value : null,
    attrColor.dominant_color,
    attrColor.secondary_color,
  ]
    .filter(Boolean)
    .map((c) => String(c).toLowerCase());

  for (const c of candidates) {
    if (c === 'gray') return 'Grey';
    const match = KNOWN_COLORS.find((known) => c.includes(known.toLowerCase()));
    if (match) return match;
  }
  return '';
}

function mapSleeveLength(raw) {
  const v = String(raw || '').toLowerCase();
  if (!v || v === 'unknown' || v === 'not_applicable') return '';
  if (v.includes('long') || v.includes('full')) return 'Long';
  if (v.includes('half') || v.includes('three') || v.includes('3/4')) return 'Half';
  if (v.includes('short') || v.includes('sleeveless') || v.includes('cap')) return 'Short';
  return '';
}

function mapPattern(raw) {
  const v = String(raw || '').toLowerCase();
  if (!v || v === 'unknown' || v === 'not_applicable') return '';
  if (v.includes('embroider')) return 'Embroidered';
  if (v.includes('floral') || v.includes('flower')) return 'Floral';
  if (v.includes('print') || v.includes('graphic') || v.includes('logo')) return 'Printed';
  if (v.includes('check') || v.includes('plaid') || v.includes('stripe') || v.includes('gingham')) {
    return 'Checked';
  }
  if (v.includes('plain') || v.includes('solid')) return 'Plain';
  return '';
}

function mapOccasion(raw) {
  const v = String(raw || '').toLowerCase();
  if (!v || v === 'unknown' || v === 'not_applicable') return '';
  if (v.includes('wed') || v.includes('bridal') || v.includes('festive')) return 'Wedding';
  if (v.includes('party') || v.includes('evening')) return 'Party';
  if (v.includes('formal') || v.includes('office') || v.includes('business')) return 'Formal';
  if (v.includes('sport') || v.includes('athletic') || v.includes('gym') || v.includes('active')) {
    return 'Sports';
  }
  if (v.includes('casual') || v.includes('daily')) return 'Casual';
  return '';
}

function inferSeason(productType, sleeveLength) {
  const pt = String(productType || '').toLowerCase();
  if (/jacket|coat|sweater|hoodie|cardigan|shawl|blazer|pullover|parka/.test(pt)) return 'Winter';
  if (/t-shirt|tee|tank|shorts|sandal|slipper|lawn|summer/.test(pt)) return 'Summer';
  if (sleeveLength === 'Long') return 'Winter';
  if (sleeveLength === 'Short') return 'Summer';
  return 'All Season';
}

function humanizeLabel(raw) {
  return String(raw || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function cleanAttrValue(attrEntry) {
  const val = attrEntry?.value;
  if (!val || val === 'unknown' || val === 'not_applicable' || val === 'not_trained') return '';
  return humanizeLabel(val);
}

function extractTags(payload, productType, color, style, pattern, occasion) {
  const tagSet = new Set();
  if (productType) tagSet.add(productType);
  if (color) tagSet.add(color);
  if (style) tagSet.add(style);
  if (pattern && pattern !== 'Plain') tagSet.add(pattern);
  if (occasion) tagSet.add(occasion);
  const visualTags = payload?.visual_analysis?.tags || payload?.visual_analysis?.style_tags;
  if (Array.isArray(visualTags)) {
    for (const t of visualTags.slice(0, 6)) {
      if (typeof t === 'string' && t.trim()) tagSet.add(humanizeLabel(t));
    }
  }
  return Array.from(tagSet).join(', ');
}

async function matchCategory(canonicalCategory, productType) {
  const categories = await memoryCache.getOrSet('categories:active_for_ai', 10 * 60 * 1000, () =>
    Category.findAll({
      where: { isActive: true },
      attributes: ['id', 'name'],
      raw: true,
    })
  );

  const candidates = [canonicalCategory, productType]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase().replace(/[_-]+/g, ' '));

  for (const cand of candidates) {
    const exact = categories.find((c) => c.name.toLowerCase() === cand);
    if (exact) return { id: String(exact.id), name: exact.name };

    const partial = categories.find(
      (c) => cand.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(cand)
    );
    if (partial) return { id: String(partial.id), name: partial.name };
  }

  // Common taxonomy aliases -> ReWearX category names
  const joined = candidates.join(' ');
  const aliasPairs = [
    [/shirt|top|blouse|kurta|tunic|polo|tee|sweater|hoodie/, 'Tops'],
    [/pant|jean|trouser|short|skirt|shalwar|legging/, 'Bottoms'],
    [/dress|gown|frock|abaya|suit/, 'Dresses'],
    [/jacket|coat|blazer|cardigan|outerwear/, 'Outerwear'],
    [/shoe|sneaker|boot|heel|sandal|footwear|loafer/, 'Footwear'],
    [/bag|handbag|backpack|tote|purse|clutch/, 'Bags'],
    [/watch|ring|necklace|jewelry|jewellery|bracelet|earring/, 'Jewelry'],
    [/cap|hat|scarf|belt|sunglass|accessory/, 'Accessories'],
  ];
  for (const [regex, target] of aliasPairs) {
    if (regex.test(joined)) {
      const hit = categories.find((c) => c.name.toLowerCase() === target.toLowerCase());
      if (hit) return { id: String(hit.id), name: hit.name };
    }
  }

  return { id: '', name: '' };
}

async function analyzeItemImage(file) {
  if (!file || !file.buffer) {
    throw ApiError.badRequest('An image file is required for AI analysis.');
  }

  const form = new FormData();
  const mimeType = file.mimetype || 'image/jpeg';
  const fileName = file.originalname || 'garment.jpg';
  form.append('image', new Blob([file.buffer], { type: mimeType }), fileName);

  const headers = {};
  if (env.aiEngine.apiKey) {
    headers['X-API-Key'] = env.aiEngine.apiKey;
  }

  let response;
  try {
    response = await fetch(`${env.aiEngine.url.replace(/\/+$/, '')}/v1/predict`, {
      method: 'POST',
      headers,
      body: form,
      signal: AbortSignal.timeout(env.aiEngine.timeoutMs),
    });
  } catch (err) {
    logger.warn(`[AI_ENGINE] Request failed: ${err.message}`);
    throw new ApiError(
      503,
      'AI Engine is currently unreachable. Please ensure the AI service is running or fill in item details manually.'
    );
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const msg = payload?.message || `AI Engine returned status ${response.status}.`;
    throw new ApiError(response.status >= 400 && response.status < 500 ? response.status : 502, msg);
  }

  const attrs = payload.attributes || {};
  const isClothing = Boolean(payload.is_clothing);
  const status = String(payload.status || 'uncertain');
  const productTypeRaw =
    payload.product_type && payload.product_type !== 'unknown'
      ? payload.product_type
      : payload.top3?.[0]?.product_type || '';
  const productType = humanizeLabel(productTypeRaw);
  const canonicalCategory = payload.canonical_category || payload.top3?.[0]?.canonical_category || '';

  const color = mapColor(attrs.color);
  const gender = mapGender(attrs.gender?.value || attrs.department?.value);
  const sleeveLength = mapSleeveLength(attrs.sleeve_type?.value);
  const pattern = mapPattern(attrs.pattern?.value);
  const occasion = mapOccasion(attrs.occasion?.value);
  const season = inferSeason(productType, sleeveLength);
  const department = cleanAttrValue(attrs.department);
  const style = cleanAttrValue(attrs.style);
  const fit = cleanAttrValue(attrs.fit);
  const neckline = cleanAttrValue(attrs.neckline);
  const length = cleanAttrValue(attrs.length);
  const pieceCount = cleanAttrValue(attrs.piece_count);
  const tags = extractTags(payload, productType, color, style, pattern, occasion);

  const matchedCategory = isClothing
    ? await matchCategory(canonicalCategory, productType)
    : { id: '', name: '' };

  const titleParts = [color, pattern && pattern !== 'Plain' ? pattern : '', productType].filter(
    Boolean
  );
  const suggestedTitle = titleParts.join(' ').trim();

  const vb = payload.visual_breakdown || {};
  const vbMaterial = vb.material?.value ? humanizeLabel(vb.material.value).toLowerCase() : '';
  const vbClosure = vb.closure?.value ? humanizeLabel(vb.closure.value).toLowerCase() : '';
  const vbCollar = vb.collar?.value ? humanizeLabel(vb.collar.value).toLowerCase() : '';
  const vbDetails = Array.isArray(vb.details)
    ? vb.details.slice(0, 3).map((d) => humanizeLabel(d).toLowerCase()).filter(Boolean)
    : [];

  const descSentences = [];
  const leadParts = [];
  if (gender) leadParts.push(`${gender}'s`);
  if (color) leadParts.push(color.toLowerCase());
  if (vbMaterial) leadParts.push(vbMaterial);
  if (productType) leadParts.push(productType.toLowerCase());
  if (leadParts.length > 0) {
    descSentences.push(`${leadParts.join(' ')}.`);
  }

  const featureParts = [];
  if (fit) featureParts.push(`${fit.toLowerCase()} fit`);
  if (sleeveLength) featureParts.push(`${sleeveLength.toLowerCase()} sleeves`);
  if (pattern && pattern !== 'Plain') featureParts.push(`${pattern.toLowerCase()} pattern`);
  if (vbCollar) featureParts.push(`${vbCollar} neckline/collar`);
  if (vbClosure) featureParts.push(`${vbClosure} closure`);
  if (vbDetails.length > 0) featureParts.push(...vbDetails);
  if (featureParts.length > 0) {
    descSentences.push(`Features ${featureParts.join(', ')}.`);
  }

  if (occasion) {
    descSentences.push(`Ideal for ${occasion.toLowerCase()} wear.`);
  }

  const suggestedDescription = descSentences
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');

  return {
    status,
    isClothing,
    rejectedReason: !isClothing
      ? payload.detection?.detected_object
        ? `Detected "${payload.detection.detected_object}" instead of clothing.`
        : payload.note || 'Image does not appear to contain a clothing item.'
      : null,
    confidence: Number(payload.confidence ?? 0),
    productType: productType || '',
    canonicalCategory: canonicalCategory || null,
    categoryId: matchedCategory.id,
    categoryName: matchedCategory.name,
    suggestedTitle,
    suggestedDescription,
    gender,
    color,
    sleeveLength,
    pattern,
    occasion,
    season,
    department,
    style,
    fit,
    neckline,
    length,
    pieceCount,
    tags,
    top3: Array.isArray(payload.top3) ? payload.top3 : [],
    latencyMs: Number(payload.latency_ms ?? 0),
    modelVersion: payload.model_version || null,
    note: payload.note || null,
  };
}

module.exports = {
  analyzeItemImage,
};
