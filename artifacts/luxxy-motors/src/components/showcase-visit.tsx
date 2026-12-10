type BusinessSummary = { base: string; address: string; hours: string; phone: string; reviews: boolean };
let cachedElement: Element | null = null;
let cached: BusinessSummary | null = null;
export function showcaseBusiness(): BusinessSummary | null {
  if (typeof document === 'undefined') return null;
  const element = document.getElementById('showcase-business');
  if (element !== cachedElement) {
    cachedElement = element;
    cached = element ? JSON.parse(element.textContent || 'null') : null;
  }
  return cached;
}
export function ShowcaseVisit({ reviews = false }: { reviews?: boolean }) {
  const info = showcaseBusiness();
  if (!info) return null;
  return <div className="showcase-visit" style={{padding:'1rem 0', fontSize:'0.95rem', lineHeight:1.55}}>
    <address style={{fontStyle:'normal'}}>{info.address}</address>
    <p>{info.hours}</p>
    {reviews && info.reviews && <a style={{textDecoration:'underline'}} href={info.base+'/reviews'}>Customer reviews</a>}
  </div>;
}
