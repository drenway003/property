import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

// Dynamically import pure TS helper via transpiled check or mirror logic check
// Note: Node v26 supports type-stripping natively for .ts imports!
const contracts = await import('../packages/contracts/src/index.ts');

test('Design reference assets remain unmodified (exact SHA-256 lock)', () => {
  const htmlPath = path.join(root, 'docs/design-reference/Property platform UI preview - Customer app.html');
  const cssPath = path.join(root, 'docs/design-reference/Property_Book_Approved_UI_Reference.css');
  assert.equal(
    crypto.createHash('sha256').update(fs.readFileSync(htmlPath)).digest('hex'),
    'fe6e322da525aec0d0f170f4ee972d4475ec3136d55d6aa4abd219950616288d'
  );
  assert.equal(
    crypto.createHash('sha256').update(fs.readFileSync(cssPath)).digest('hex'),
    '3b2858451c56fa6399d5ca07dbb49b68b30e6ae6f2fc020cedea965e6046e5d2'
  );
});

test('Canonical UI CSS contains no gradients, blur, or glow', () => {
  const uiCss = fs.readFileSync(path.join(root, 'packages/ui/styles/ui.css'), 'utf8');
  assert.equal(/linear-gradient|radial-gradient|backdrop-filter/i.test(uiCss), false);
  assert.match(uiCss, /--c-primary:\s*#1B64D6/);
  assert.match(uiCss, /--c-badge-property:\s*#067647/);
});

test('No PWA manifest or service worker exists in apps/web/public', () => {
  const publicDir = path.join(root, 'apps/web/public');
  if (fs.existsSync(publicDir)) {
    const files = fs.readdirSync(publicDir);
    assert.equal(files.some((f) => /manifest|sw\.js|service-worker/i.test(f)), false);
  }
});

test('Sri Lankan NIC validator accepts valid old/new and rejects invalid/mismatched DOB', () => {
  const newMale = contracts.validateSriLankanNic('199512345678');
  assert.equal(newMale.valid, true);
  assert.equal(newMale.format, 'new_12_digit');
  assert.equal(newMale.gender, 'male');
  assert.match(newMale.masked, /^\*{8}5678$/);

  const oldFemale = contracts.validateSriLankanNic('905501234V');
  assert.equal(oldFemale.valid, true);
  assert.equal(oldFemale.format, 'old_9_plus_suffix');
  assert.equal(oldFemale.gender, 'female');
  assert.equal(oldFemale.derivedDob, '1990-02-19');

  const oldX = contracts.validateSriLankanNic('881201234X');
  assert.equal(oldX.valid, true);
  assert.equal(oldX.requiresManualReview, true);

  const badDay = contracts.validateSriLankanNic('199599945678');
  assert.equal(badDay.valid, false);

  const mismatch = contracts.validateSriLankanNic('199055012345', '1990-01-01');
  assert.equal(mismatch.valid, false);
});

test('Sri Lankan phone normalization produces E.164 and masked form', () => {
  assert.deepEqual(contracts.normalizeSriLankanPhone('077 123 4567'), {
    valid: true,
    e164: '+94771234567',
    masked: '+94 •• ••• 4567',
  });
  assert.equal(contracts.normalizeSriLankanPhone('0112345678').valid, false);
});

test('FREE mode master lock overrides all commercial flags and strips promoted marker', () => {
  assert.equal(contracts.isCommercialAllowed('FREE', true), false);
  assert.equal(contracts.isCommercialAllowed('FREE', false), false);
  assert.equal(contracts.isCommercialAllowed('PAID', false), false);
  assert.equal(contracts.isCommercialAllowed('PAID', true), true);

  const cleaned = contracts.filterPublicConfigForMode({
    platform_mode: 'FREE',
    config_version: 1,
    launch_districts: [],
    free_personal_quota: 3,
    free_business_quota: 10,
    listing_expiry_days: 45,
    features: { 'marketplace.browse': true, 'commerce.checkout': true, 'commerce.catalog': true },
    commercial_enabled: true,
  });
  assert.equal(cleaned.commercial_enabled, false);
  assert.equal('commerce.checkout' in cleaned.features, false);
  assert.equal('commerce.catalog' in cleaned.features, false);
  assert.equal(cleaned.features['marketplace.browse'], true);

  const listing = contracts.sanitizePublicListingForMode(
    { id: '1', is_promoted: true },
    'FREE'
  );
  assert.equal(listing.is_promoted, false);
});

test('Trilingual smart search parser achieves >=80% benchmark across EN/SI/TA', () => {
  const cases = [
    { q: '3 bedroom house Kandy under 50k', check: (r) => r.bedrooms === 3 && r.category === 'house' && r.district === 'kandy' && r.maxPriceMinor === 5000000 },
    { q: 'room for girls near Peradeniya university', check: (r) => r.city === 'peradeniya' && r.suitability === 'Female only' },
    { q: '20 perch land Kurunegala for sale', check: (r) => r.minPerches === 20 && r.category === 'land' && r.district === 'kurunegala' && r.listingType === 'buy' },
    { q: 'annex with parking Colombo 5 under 40k', check: (r) => r.category === 'annex' && r.city === 'colombo_05' && r.maxPriceMinor === 4000000 },
    { q: 'කොළඹ මහල් නිවාස 2 bedroom', check: (r) => r.district === 'colombo' && r.category === 'apartment' && r.bedrooms === 2 },
    { q: 'පේරාදෙණිය බෝඩිං', check: (r) => r.city === 'peradeniya' && r.category === 'boarding_house' },
    { q: 'கொழும்பு வீடு வாடகை', check: (r) => r.district === 'colombo' && r.category === 'house' && r.listingType === 'rent' },
    { q: 'கண்டி காணி விற்பனை', check: (r) => r.district === 'kandy' && r.category === 'land' && r.listingType === 'buy' },
  ];
  const passed = cases.filter((c) => c.check(contracts.parseSmartSearch(c.q))).length;
  assert.ok(passed / cases.length >= 0.8, `Expected >=80%, got ${passed}/${cases.length}`);
});
