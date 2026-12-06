import { currentTenant } from './tenant-context';
import { usesShippedMultiChoiceLogo } from './published-dealer-logo';

const origin = 'https://multichoicemotors.co.uk';
const brand = origin + '/brand/multi-choice-motors/';
const logo = brand + 'multi-choice-wordmark.svg';
const footer = brand + 'multi-choice-wordmark-white.svg';
const hero = brand + 'showroom-plates-m.jpg';
const retired = new Map([
  ['51bf16cb-faf1-43f0-8f40-2cbe544a6b69', logo],
  ['0bdd435e-13c6-41d8-ab35-47d1867ec04f', footer],
  ['12f86896-51f9-4e38-be24-b8ab5d243c9c', hero],
]);

export function isMultiChoiceWebsite() {
  const tenant = currentTenant();
  return tenant && usesShippedMultiChoiceLogo(tenant.dealerId, tenant.canonicalOrigin);
}

export function retiredWebsiteAsset(id: string) {
  return isMultiChoiceWebsite() ? retired.get(id.toLowerCase()) : undefined;
}

type WebsiteBranding = {
  identity?: { logoAsset?: string };
  presentation?: { footerLogoUrl?: string; heroImageUrl?: string };
};

export function publishedWebsiteBranding<T extends WebsiteBranding>(config: T): T {
  if (!config || !isMultiChoiceWebsite()) return config;
  const presentation = { ...config.presentation, footerLogoUrl: footer };
  // Older settings and saved revisions may still reference uploaded assets.
  for (const [field, value] of Object.entries(presentation)) {
    if (!field.endsWith('Url') || typeof value !== 'string') continue;
    try {
      const url = new URL(value, origin);
      if (![origin, 'https://www.multichoicemotors.co.uk'].includes(url.origin)) continue;
      const match = /^\/api\/website-assets\/([\da-f-]+)$/i.exec(url.pathname);
      const replacement = match && retired.get(match[1].toLowerCase());
      if (replacement) Object.assign(presentation, { [field]: replacement });
    } catch { /* Existing settings validation handles invalid values. */ }
  }
  return { ...config, identity: { ...config.identity, logoAsset: logo }, presentation };
}

// Match the supplier's exact photo revision. A different car or revised photo at
// a recycled feed URL must never inherit an earlier vehicle's photograph.
const supplier = 'https://cdn.images.autoexposure.co.uk/AETA22820/';
const websitePhotos = new Map<string, string>();
for (const [advert, revision, positions] of [
  ['AETV53523671', '20261201125826', [1, 2, 3, 6]],
  ['AETV95367585', '20261224045931', [1, 2]],
] as const) {
  for (const position of positions) {
    const name = advert + '_' + position + '.jpg';
    websitePhotos.set(supplier + name + '?t=' + revision, brand + 'stock/' + revision + '-' + name);
  }
}
const photoCopies = new Set(websitePhotos.values());

export function isPublishedMultiChoicePhoto(url: string) {
  return photoCopies.has(url);
}

export function websiteStockPhoto(url: string): string;
export function websiteStockPhoto(url: string | null): string | null;
export function websiteStockPhoto(url: string | null) {
  return url && isMultiChoiceWebsite() ? websitePhotos.get(url) ?? url : url;
}
