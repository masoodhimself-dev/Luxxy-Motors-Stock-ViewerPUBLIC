import assert from 'node:assert/strict';
import test from 'node:test';
import { runWithTenant, type TenantContext } from './lib/tenant-context';
import { publishedWebsiteBranding, retiredWebsiteAsset, refreshedStockPhotos, websiteStockPhoto } from './lib/multi-choice-website-media';
import { permittedBrochureImage } from './lib/vehicle-brochure-images';

const tenant: TenantContext = { dealerId: 'multi-choice-motors', canonicalOrigin: 'https://multichoicemotors.co.uk', platform: 'cazoo', sourceUrl: '', retailerId: '' };
const root = tenant.canonicalOrigin + '/brand/multi-choice-motors/';
const assets = tenant.canonicalOrigin + '/api/website-assets/';
const oldHeader = '51bf16cb-faf1-43f0-8f40-2cbe544a6b69';
const oldFooter = '0bdd435e-13c6-41d8-ab35-47d1867ec04f';
const oldHero = '12f86896-51f9-4e38-be24-b8ab5d243c9c';
const settings = { identity: { name: 'Multi Choice Motors', logoAsset: assets + oldHeader }, presentation: { websiteTemplate: 'borz', footerLogoUrl: assets + oldFooter, heroImageUrl: assets + oldHero } };
const supplierPhoto = 'https://cdn.images.autoexposure.co.uk/AETA22820/AETV53523671_1.jpg?t=20261201125826';

test('published settings, restored revisions and old direct links use the approved artwork', () => runWithTenant(tenant, () => {
  const branded = publishedWebsiteBranding(settings);
  assert.equal(branded.identity.logoAsset, root + 'multi-choice-wordmark.svg');
  assert.equal(branded.presentation.footerLogoUrl, root + 'multi-choice-wordmark-white.svg');
  assert.equal(branded.presentation.heroImageUrl, root + 'showroom-plates-m.jpg');
  assert.equal(branded.presentation.websiteTemplate, 'borz');
  assert.equal(settings.identity.logoAsset, assets + oldHeader);
  for (const [id, replacement] of [[oldHeader, branded.identity.logoAsset], [oldFooter, branded.presentation.footerLogoUrl], [oldHero, branded.presentation.heroImageUrl]]) assert.equal(retiredWebsiteAsset(id), replacement);
  const changedHero = { ...settings, presentation: { ...settings.presentation, heroImageUrl: 'https://example.com/new.jpg' } };
  assert.equal(publishedWebsiteBranding(changedHero).presentation.heroImageUrl, changedHero.presentation.heroImageUrl);
}));

test('the public stock and brochure use the exact reviewed photo revision', () => runWithTenant(tenant, () => {
  const photo = websiteStockPhoto(supplierPhoto);
  assert.equal(photo, root + 'stock/20261201125826-AETV53523671_1.jpg');
  assert.equal(permittedBrochureImage(photo)?.href, photo);
  assert.equal(permittedBrochureImage(root + 'unknown.jpg'), null);
  for (const other of [supplierPhoto.replace('_1.', '_4.'), supplierPhoto.replace('AETA22820', 'AETA99999'), supplierPhoto + '0']) assert.equal(websiteStockPhoto(other), other);
  assert.equal(websiteStockPhoto(null), null);
}));

test('another dealer keeps its own settings, uploads and supplier photographs', () => runWithTenant({ ...tenant, dealerId: 'other-dealer', canonicalOrigin: 'https://other.example' }, () => {
  assert.equal(publishedWebsiteBranding(settings), settings);
  assert.equal(retiredWebsiteAsset(oldHeader), undefined);
  assert.equal(websiteStockPhoto(supplierPhoto), supplierPhoto);
}));

test('an import can renew a photo URL without bringing back the retired wall sign', async () => runWithTenant(tenant, async () => {
  const refreshed = supplierPhoto.replace('20261201125826', '20261209100000');
  const copy = websiteStockPhoto(supplierPhoto);
  let reads = 0;
  const photos = await refreshedStockPhotos([supplierPhoto, refreshed, refreshed, 'https://example.com/other.jpg', null], async () => { reads++; return '0112e3a25c1ff378010238f99a7d58358583eb2ef8d251ce599740a4e7f6f54a'; });
  assert.equal(reads, 1);
  assert.equal(photos.get(refreshed), copy);
  assert.equal((await refreshedStockPhotos([refreshed], async () => 'different image')).get(refreshed), refreshed);
  assert.equal((await refreshedStockPhotos([refreshed], async () => null)).get(refreshed), null);
}));
