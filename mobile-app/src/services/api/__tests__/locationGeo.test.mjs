import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COUNTRY,
  PAKISTAN_CITIES,
  PAKISTAN_PROVINCES,
} from '../../location/pakistanCities.ts';
import {
  extractCityFromGeocodePlace,
  findCityPreset,
  findNearestPresetCity,
  haversineDistanceKm,
  isProvinceOrTerritory,
  isValidCoordinates,
  searchPakistanCities,
} from '../../location/locationResolverCore.ts';

test('Pakistan city dataset covers all 7 provinces/territories without duplicates', () => {
  assert.equal(DEFAULT_COUNTRY, 'Pakistan');
  assert.ok(PAKISTAN_CITIES.length >= 90, `Expected >= 90 cities, got ${PAKISTAN_CITIES.length}`);

  const provincesCovered = new Set(PAKISTAN_CITIES.map((c) => c.province));
  for (const prov of PAKISTAN_PROVINCES) {
    assert.ok(provincesCovered.has(prov), `Missing province coverage: ${prov}`);
  }

  const keys = new Set();
  for (const city of PAKISTAN_CITIES) {
    assert.equal(city.country, 'Pakistan');
    assert.ok(isValidCoordinates(city.lat, city.lng), `Invalid coords for ${city.name}`);
    const key = `${city.name.toLowerCase()}::${city.province.toLowerCase()}`;
    assert.ok(!keys.has(key), `Duplicate city entry: ${key}`);
    keys.add(key);
  }
});

test('GPS reverse-geocoding resolves Abbottabad instead of KPK / Khyber Pakhtunkhwa', () => {
  // Case 1: Geocoder returns KPK in region and Abbottabad District in subregion/district, city missing
  const label1 = extractCityFromGeocodePlace(
    {
      city: null,
      subregion: 'Hazara Division',
      district: 'Abbottabad District',
      region: 'Khyber Pakhtunkhwa',
      country: 'Pakistan',
    },
    34.1688,
    73.2215,
    PAKISTAN_CITIES
  );
  assert.equal(label1, 'Abbottabad');
  assert.equal(isProvinceOrTerritory(label1), false);

  // Case 2: Geocoder mistakenly puts KPK in city field -> rejected and resolved via coordinates
  const label2 = extractCityFromGeocodePlace(
    {
      city: 'KPK',
      region: 'Khyber Pakhtunkhwa',
      country: 'Pakistan',
    },
    34.1688,
    73.2215,
    PAKISTAN_CITIES
  );
  assert.equal(label2, 'Abbottabad');
});

test('GPS reverse-geocoding resolves Islamabad, Lahore, Karachi, and Peshawar cleanly', () => {
  assert.equal(
    extractCityFromGeocodePlace(
      { city: 'Islamabad', region: 'Islamabad Capital Territory', country: 'Pakistan' },
      33.6844,
      73.0479,
      PAKISTAN_CITIES
    ),
    'Islamabad'
  );
  assert.equal(
    extractCityFromGeocodePlace(
      { city: 'Lahore', region: 'Punjab', country: 'Pakistan' },
      31.5204,
      74.3587,
      PAKISTAN_CITIES
    ),
    'Lahore'
  );
  assert.equal(
    extractCityFromGeocodePlace(
      { city: 'Karachi', region: 'Sindh', country: 'Pakistan' },
      24.8607,
      67.0011,
      PAKISTAN_CITIES
    ),
    'Karachi'
  );
  assert.equal(
    extractCityFromGeocodePlace(
      { city: 'Peshawar City', region: 'Khyber Pakhtunkhwa', country: 'Pakistan' },
      34.0151,
      71.5249,
      PAKISTAN_CITIES
    ),
    'Peshawar'
  );
});

test('Province, territory, and division names are never accepted as city names', () => {
  const adminNames = [
    'KPK',
    'Khyber Pakhtunkhwa',
    'Punjab',
    'Sindh',
    'Balochistan',
    'Gilgit-Baltistan',
    'Azad Kashmir',
    'Islamabad Capital Territory',
    'ICT',
    'Hazara Division',
    'Pakistan',
  ];
  for (const name of adminNames) {
    assert.equal(isProvinceOrTerritory(name), true, `Should reject ${name}`);
    assert.equal(findCityPreset(name, PAKISTAN_CITIES), null, `Should not match preset for ${name}`);
  }
});

test('Search finds secondary cities and aliases beyond the original 16 presets', () => {
  for (const query of ['Haripur', 'Mansehra', 'Swat', 'Gwadar', 'Skardu', 'DG Khan']) {
    const results = searchPakistanCities(query, PAKISTAN_CITIES, 'Pakistan');
    assert.ok(results.length > 0, `Expected search results for "${query}"`);
  }

  const swatMatches = searchPakistanCities('Swat', PAKISTAN_CITIES, 'Pakistan');
  assert.equal(swatMatches[0].name, 'Mingora');
  assert.equal(swatMatches[0].province, 'Khyber Pakhtunkhwa');

  const abbottabadMatches = searchPakistanCities('Abbottabad', PAKISTAN_CITIES, 'Pakistan');
  assert.equal(abbottabadMatches[0].name, 'Abbottabad');
  assert.equal(abbottabadMatches[0].province, 'Khyber Pakhtunkhwa');
});

test('Haversine distance and nearest-city fallback calculate accurate distances', () => {
  const distIsbToRwp = haversineDistanceKm(33.6844, 73.0479, 33.5651, 73.0169);
  assert.ok(distIsbToRwp > 10 && distIsbToRwp < 20, `Expected ~13.6 km, got ${distIsbToRwp}`);

  const nearestToHaripur = findNearestPresetCity(33.995, 72.911, PAKISTAN_CITIES);
  assert.equal(nearestToHaripur?.name, 'Haripur');
});
