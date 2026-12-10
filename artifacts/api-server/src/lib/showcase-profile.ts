import { z } from 'zod/v4';

const sourceUrl = z.url().max(2048).refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
});
export const showcaseProfile = z.object({
  address: z.string().min(1).max(500),
  townOnly: z.boolean(),
  phone: z.string().max(60),
  hours: z.string().min(1).max(1000),
  homepageOnly: z.boolean(),
  rating: z.number().min(0).max(5).nullable(),
  count: z.number().int().nonnegative().nullable(),
  ratingSource: sourceUrl,
  reviews: z.array(z.object({
    text: z.string().min(1).max(12000), date: z.string().max(200).nullable(),
    source: sourceUrl, excerpt: z.boolean(),
  }).strict()).max(100),
}).strict();
export type ShowcaseProfile = z.infer<typeof showcaseProfile>;
export const showcaseProfileBatch = z.array(z.object({
  dealerId: z.string().regex(/^demo-[a-z0-9-]+$/), retailerId: z.string().regex(/^\d+$/), profile: showcaseProfile,
}).strict()).min(1).max(100).refine(rows => new Set(rows.map(row => row.dealerId)).size === rows.length);
export function publicProfileSummary(p: ShowcaseProfile, base: string) {
  return { address:p.address, phone:p.phone, hours:p.hours, base, reviews:!p.homepageOnly && p.rating !== null };
}

const escape = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function showcaseBusinessPage(p: ShowcaseProfile, name: string, design: string, base: string, page: 'reviews'|'contact'|'home', chooser: string) {
  const title = page === 'reviews' ? 'Customer reviews' : page === 'contact' ? 'Contact us' : name;
  const address = '<address>'+escape(p.address)+'</address>';
  const hours = '<p>'+escape(p.hours)+'</p>';
  const phone = p.phone ? '<span>'+escape(p.phone)+'</span>' : '';
  const nav = p.homepageOnly ? '' : '<a href="'+base+'/stock">Stock</a><a href="'+base+'/contact">Contact</a>'+(p.rating === null ? '' : '<a href="'+base+'/reviews">Reviews</a>');
  const rating = p.rating === null ? '' : '<section aria-label="Auto Trader rating"><p class="score">'+p.rating+' <small>/ 5</small></p><p>Auto Trader rating'+(p.count===null ? '' : ' · '+p.count+' reviews')+'</p><a rel="noreferrer" href="'+escape(p.ratingSource)+'">View source on Auto Trader</a></section>';
  const quotes = p.reviews.map(r => '<article><blockquote>'+escape(r.text)+'</blockquote><p>'+(r.excerpt?'Excerpt · ':'')+escape(r.date || 'Publication date unavailable')+' · <a rel="noreferrer" href="'+escape(r.source)+'">'+escape(new URL(r.source).hostname.replace(/^www\./,''))+'</a></p></article>').join('');
  const details = '<section><h2>Visit the dealership</h2>'+address+hours+(phone?'<p>'+phone+'</p>':'')+'</section>';
  const main = page==='reviews' ? rating+quotes : details+(p.homepageOnly?rating:'');
  const font = design==='abaza' ? 'Sora,Arial,sans-serif' : design==='brierfield' ? '"Space Grotesk",Arial,sans-serif' : 'Arial,sans-serif';
  const theme = design==='abaza' ? '#172331' : design==='brierfield' ? '#172c37' : '#161819';
  const face = design==='abaza' ? '/fonts/abaza/sora-latin.woff2' : design==='brierfield'
    ? '/fonts/brierfield/space-grotesk-latin.woff2' : '/borz-template/assets/fonts/inter-latin.woff2';
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<title>${escape(title)}${page==='home'?'':' | '+escape(name)}</title>
<style>
@font-face{font-family:Showcase;src:url("${face}") format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
body{margin:0;color:#17212a;background:#fff;font:16px/1.55 Showcase,${font}}
header,footer{background:${theme};color:white}
header>div,footer>div,main{width:min(100% - 40px,1100px);margin:auto}
header>div,nav{display:flex;flex-wrap:wrap;align-items:center;gap:1.3rem}
header>div{justify-content:space-between;padding:22px 0}
strong{font-size:1.3rem}a{color:inherit;text-underline-offset:4px}a:hover{text-decoration-thickness:2px}
main{padding:clamp(32px,7vw,92px) 0;min-height:53vh}
h1{font-size:clamp(34px,6vw,68px);line-height:1.07;letter-spacing:-.035em;margin:14px 0 32px}
section,article{max-width:760px;border-top:1px solid #cdd3d5;padding:24px 0}
article p{font-size:.9rem;color:#48535a}.score{font-size:2.8rem;font-weight:700;line-height:1;margin:0}.score small{font-size:1.4rem}
blockquote{margin:0;white-space:pre-wrap;font-size:1.15rem}address{font-style:normal}
footer>div{padding:30px 0}footer nav{margin-top:12px}header nav a{padding:4px 0}
@media(max-width:600px){header>div{gap:10px}header nav{order:3;width:100%;gap:16px}}
</style></head><body>
<header><div><a href="${base}/"><strong>${escape(name)}</strong></a><nav aria-label="Dealership">${nav}</nav>${phone}</div></header>
<main><a href="${chooser}">Website designs</a><h1>${escape(title)}</h1>${main}</main>
<footer><div><strong>${escape(name)}</strong>${address}${hours}${phone}<nav>${nav}</nav></div></footer>
</body></html>`;
}
