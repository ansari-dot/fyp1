'use strict';

// Unit tests for the visual-search ranking logic. The AI engine and the
// catalogue are replaced with in-memory fakes, so no MySQL or AI is needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { VisualSearchService } = require('../services/visualSearchService');

const svc = new VisualSearchService({ ai: {}, items: {}, categories: {} });

const fullQuery = {
  exactCategoryIds: [10],
  relatedCategoryIds: [11],
  color: 'blue',
  gender: 'male',
  pattern: 'solid',
  sleeveLength: 'long',
  occasion: 'casual',
};

test('UT-01 score: item matching every attribute scores 100', () => {
  const item = { categoryId: 10, color: 'Blue', gender: 'male', pattern: 'solid', sleeveLength: 'long', occasion: 'casual' };
  const { matchScore, matched } = svc.score(item, fullQuery);
  assert.equal(matchScore, 100);
  assert.deepEqual(matched, ['category', 'color', 'gender', 'pattern', 'sleeveLength', 'occasion']);
});

test('UT-02 score: item matching nothing scores 0', () => {
  const item = { categoryId: 99, color: 'red', gender: 'female', pattern: 'floral', sleeveLength: 'short', occasion: 'party' };
  assert.equal(svc.score(item, fullQuery).matchScore, 0);
});

test('UT-03 score: related category earns partial credit, below an exact match', () => {
  const exact = svc.score({ categoryId: 10 }, { ...fullQuery, color: null, gender: null, pattern: null, sleeveLength: null, occasion: null });
  const related = svc.score({ categoryId: 11 }, { ...fullQuery, color: null, gender: null, pattern: null, sleeveLength: null, occasion: null });
  assert.equal(exact.matchScore, 100);
  assert.ok(related.matchScore > 0 && related.matchScore < exact.matchScore);
  assert.deepEqual(related.matched, ['similarCategory']);
});

test('UT-04 score: unisex item matches any requested gender', () => {
  const { matched } = svc.score({ categoryId: 99, gender: 'unisex' }, fullQuery);
  assert.ok(matched.includes('gender'));
});

test('UT-05 search: a photo rejected by the AI returns no results and skips the catalogue', async () => {
  let catalogueQueried = false;
  const fake = new VisualSearchService({
    ai: { analyzeItemImage: async () => ({ isClothing: false, status: 'rejected' }) },
    items: { listItems: async () => { catalogueQueried = true; return { items: [] }; } },
    categories: {},
  });
  const res = await fake.search({ buffer: Buffer.from('x') });
  assert.equal(res.query, null);
  assert.deepEqual(res.results, []);
  assert.equal(catalogueQueried, false);
});
