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
const originalDigests = new Map<string, string>();
const reviewedPaths = new Set<string>();
for (const [name, revision, digest] of [
  ['AETV53523671_1.jpg', '20261201125826', '0112e3a25c1ff378010238f99a7d58358583eb2ef8d251ce599740a4e7f6f54a'],
  ['AETV53523671_2.jpg', '20261201125826', '6833d799b27b17e1c9b1ceff63caa240384dbf23b515136974283c40f7252231'],
  ['AETV53523671_3.jpg', '20261201125826', '5e2e93fb5ab51fcd8d502a01bf878443b5d523c41faf53171c298469f8f1b389'],
  ['AETV53523671_6.jpg', '20261201125826', '5d1ed43effc2ac731cf06f6feaeff256c1f4b9ed88b8c518c7e3fe5c9ad45296'],
  ['AETV95367585_1.jpg', '20261224045931', 'a7e163250b5ca2c22788923fa69c0e3fcf39fb3eeefc4d665d02cba488d30077'],
  ['AETV95367585_2.jpg', '20261224045931', '919c2ac608ae810df055c5c3f0901f864e79f942f42e86942480a84df646f8f0'],
] as const) {
  const source = supplier + name;
  const copy = brand + 'stock/' + revision + '-' + name;
  reviewedPaths.add(source);
  websitePhotos.set(source + '?t=' + revision, copy);
  originalDigests.set(digest, copy);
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

// The supplier may refresh the timestamp on an unchanged photograph.
export async function refreshedStockPhotos(urls: (string | null)[], readDigest: (url: string) => Promise<string | null>): Promise<Map<string, string | null>> {
  const resolved = new Map<string, string | null>();
  if (!isMultiChoiceWebsite()) return resolved;
  const refreshed = [...new Set(urls)].filter((url): url is string => {
    if (!url || websitePhotos.has(url)) return false;
    const [path, query] = url.split(/\?(.*)/s);
    return reviewedPaths.has(path) && (query === undefined || /^t=\d{1,20}$/.test(query));
  });
  await Promise.all(refreshed.map(async url => {
    const digest = await readDigest(url);
    resolved.set(url, digest ? originalDigests.get(digest) ?? url : null);
  }));
  return resolved;
}
