import { createContext, forwardRef, useContext, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Heart, Menu, Pause, Phone, Play, Search } from 'lucide-react';
import { isUKNumberPlate, vehicleDetailPath } from '@workspace/vehicle-meta';
import { DealerWordmark } from '@/components/brand/wordmark';
import type { MultiHomeSettings } from '@/components/multi-home-header';
import { getEnquiryHref, getPhoneHref } from '@/lib/cta-helpers';
import type { Car } from '@/lib/stock-context';
import { formatPrice, getThumbnailUrl, vehicleDisplayTitle } from '@/lib/utils';
import { isMultiChoiceWebsite } from '@/lib/multi-home-scope';
import { getMakeLogoSrc } from '@/lib/make-logo';
import { homepageFeaturedCars } from '@/lib/homepage-featured-cars';
import { applyStockFilters } from '@/features/stock-search/apply-filters';
import { createStockFilters } from '@/features/stock-search/url';
import { multiChoiceHomeSections } from '@/lib/multi-choice-home-sections';
import './prestige.css';

const stock = '/stock';
const asset = '/brand/prestige';
export const PrestigeDesign = createContext(false);
export const usePrestigeDesign = () => useContext(PrestigeDesign);

export function prestigeSpecIcon(label: string) {
  const fields = [
    [/^make$/i, 'make'], [/^model$/i, 'model'], [/mileage|odometer/i, 'mileage'], [/fuel/i, 'fuel'], [/transmission|gearbox/i, 'transmission'],
    [/engine/i, 'engine'], [/year|first registered/i, 'year'], [/body/i, 'body'],
    [/colour|color/i, 'colour'], [/doors/i, 'doors'], [/seats/i, 'seats'],
    [/owner|keeper/i, 'owners'], [/co₂|co2|emissions/i, 'co2'],
    [/tax/i, 'tax'], [/ulez/i, 'ulez'], [/insurance/i, 'insurance'],
  ] as const;
  const icon = fields.find(([pattern]) => pattern.test(label))?.[1];
  return icon ? `${asset}/icons/spec/${icon}.svg` : undefined;
}

const suppliedMakes = new Set(['bmw', 'ford', 'honda', 'porsche', 'vauxhall', 'volkswagen']);

export function prestigeMakeBadge(make?: string | null) {
  const key = make?.toLowerCase() || '';
  return suppliedMakes.has(key) ? `${asset}/photo/${key}-dark.png` : getMakeLogoSrc(make);
}

export function PrestigeBreadcrumb({ vehicle, stockHref = '/stock', stockLabel = 'Stock', onStockReturn }: {
  vehicle?: Car; stockHref?: string; stockLabel?: string; onStockReturn?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const [location] = useLocation();
  const query = new URLSearchParams(useSearch());
  const names: Record<string, string> = { '/stock': 'Used cars', '/contact': 'Contact us', '/saved': 'Saved cars', '/warranty': 'Warranty',
    '/enquire': query.get('type') === 'viewing' ? 'Book a test drive' : query.get('type') === 'part_exchange' ? 'Part exchange' : 'Enquiry' };
  const current = vehicle ? [vehicle.year, vehicleDisplayTitle(vehicle), vehicle.variant || vehicle.trim].filter(Boolean).join(' ') : names[location];
  if (!current) return null;
  return <nav className="pre-crumb" aria-label="Breadcrumb"><ol>
    <li><Link href="/">Home</Link></li>
    {vehicle && <li><Link href={stockHref} onClick={onStockReturn}>{stockLabel}</Link></li>}
    {vehicle?.make && <li><Link href={'/stock?' + new URLSearchParams({ make: vehicle.make })}>{vehicle.make}</Link></li>}
    {vehicle?.make && vehicle.model && <li><Link href={'/stock?' + new URLSearchParams({ make: vehicle.make, model: vehicle.model })}>{vehicle.model}</Link></li>}
    <li aria-current="page">{current}</li>
  </ol></nav>;
}

export function PrestigePageTitle({ title, photo }: { title: string; photo: 'warranty-banner.webp' | 'contact-banner.webp' | 'part-exchange.avif' }) {
  return <header className="pre-page-title"><h1>{title}</h1><img src={asset + '/photo/' + photo} alt="" width={640} height={280} /></header>;
}

function serviceLinks(settings: MultiHomeSettings, enquiriesEnabled: boolean) {
  const sections = multiChoiceHomeSections(settings);
  return [
    ['Showroom', stock],
    ...(sections.partExchange && enquiriesEnabled ? [['Sell or part exchange', '/enquire?type=part_exchange']] : []),
    ...(sections.warranty ? [['Warranty', '/warranty']] : []),
    ['Contact us', '/contact'],
  ];
}

export const PrestigeHeader = forwardRef<HTMLElement, {
  settings: MultiHomeSettings;
  enquiriesEnabled: boolean;
  onLogoClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}>(function PrestigeHeader({ settings, enquiriesEnabled, onLogoClick }, ref) {
  const [location] = useLocation();
  const query = useSearch();
  const phone = getPhoneHref(settings);
  const links = serviceLinks(settings, enquiriesEnabled);
  return <header ref={ref} data-site-header className="pre-header">
    <div className="pre-wrap pre-header-grid">
      <Link href="/" className="pre-wordmark" aria-label={settings.identity.name + ' home'} onClick={onLogoClick}>
        <DealerWordmark {...settings.identity} logoAsset={settings.presentation?.footerLogoUrl || settings.identity.logoAsset} />
      </Link>
      <div className="pre-header-links">
        <div className="pre-utility"><Link href="/saved"><Heart size={14} aria-hidden="true" />Saved cars</Link><Link href="/contact#contact-hours-heading"><Clock size={14} aria-hidden="true" />Opening hours</Link>{phone && <a href={phone}><Phone size={13} aria-hidden="true" />{settings.contact.phone}</a>}</div>
        <nav aria-label="Main navigation">{links.map(([name, href]) => <Link href={href} key={href}>{name}</Link>)}</nav>
      </div>
      <div className="pre-mobile">
        {phone && <a href={phone} aria-label="Call the showroom"><Phone size={21} /></a>}
        <details key={location + query} onKeyDown={event => {
          if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); }
        }}><summary aria-label="Site menu"><Menu size={25} /></summary>
          <nav aria-label="Mobile navigation">{links.map(([name, href]) => <Link href={href} key={href}>{name}</Link>)}<Link href="/saved">Saved cars</Link></nav>
        </details>
      </div>
    </div>
  </header>;
});

function PrestigeCard({ car }: { car: Car }) {
  const price = car.price != null && car.price > 0 ? formatPrice(car.price, car.currency) : 'Ask for price';
  const photo = getThumbnailUrl(car);
  const facts = [['year', car.year], ['mileage', car.mileage != null ? `${car.mileage.toLocaleString('en-GB')} miles` : null], ['transmission', car.transmission], ['fuel', car.fuel], ['colour', car.colour]];
  return <article className="pre-card">
    <div className="pre-card-photo">
      {photo && <img src={photo} alt="" width={640} height={480} loading="lazy" />}
      <span className="pre-card-price">{price}</span>
    </div>
    <div className="pre-card-copy">
      <h3><Link href={vehicleDetailPath(car)}>{vehicleDisplayTitle(car)}</Link></h3>
      {car.variant && <p>{car.variant}</p>}
      <ul>{facts.filter(([, value]) => value).map(([name, value]) => <li key={name}><img src={`${asset}/icons/spec/${name}.svg`} alt="" />{value}</li>)}</ul>
    </div>
  </article>;
}

export function PrestigeHome({ settings, cars, isLoading, error, enquiriesEnabled }: {
  settings: MultiHomeSettings;
  cars: Car[];
  isLoading: boolean;
  error: string | null;
  enquiriesEnabled: boolean;
}) {
  const [, navigate] = useLocation();
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [finderMode, setFinderMode] = useState<'stock' | 'sell'>('stock');
  const [registration, setRegistration] = useState('');
  const [registrationError, setRegistrationError] = useState(false);
  const featuredRail = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [canScroll, setCanScroll] = useState(false);
  const [browseBy, setBrowseBy] = useState<'make' | 'bodyType'>('make');
  const makes = [...new Set(cars.flatMap(car => car.make ? [car.make] : []))].sort();
  const models = [...new Set(cars.flatMap(car => car.model && (!make || car.make === make) ? [car.model] : []))].sort();
  const bodyTypes = [...new Set(cars.flatMap(car => car.bodyType ? [car.bodyType] : []))].sort();
  const featured = homepageFeaturedCars(cars, settings.featuredVehicleIds ?? []).slice(0, 8);
  const matchCount = applyStockFilters(cars, { ...createStockFilters(), make, model, minPrice: min, maxPrice: max }).items.length;
  const allowSell = multiChoiceHomeSections(settings).partExchange && enquiriesEnabled;

  function moveFeatured(direction: number) {
    const rail = featuredRail.current;
    if (!rail) return;
    const end = rail.scrollWidth - rail.clientWidth;
    const atStart = rail.scrollLeft <= 1;
    const atEnd = rail.scrollLeft >= end - 1;
    const step = rail.querySelector('article')?.getBoundingClientRect().width ?? rail.clientWidth;
    let left = rail.scrollLeft + direction * (step + (parseFloat(getComputedStyle(rail).columnGap) || 0));
    if (direction < 0 && atStart) left = end;
    if (direction > 0 && atEnd) left = 0;
    rail.scrollTo({ left, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  useEffect(() => {
    const rail = featuredRail.current;
    if (!rail) return;
    const update = () => setCanScroll(rail.scrollWidth > rail.clientWidth + 1);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [featured.length]);

  useEffect(() => {
    const rail = featuredRail.current;
    if (!rail || !playing || !canScroll) return;
    let timer: number | undefined;
    let visible = false;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function updateTimer() {
      window.clearInterval(timer);
      if (visible && !document.hidden && !motion.matches) timer = window.setInterval(() => moveFeatured(1), 3000);
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; updateTimer(); }, { threshold: .5 });
    observer.observe(rail);
    motion.addEventListener('change', updateTimer);
    document.addEventListener('visibilitychange', updateTimer);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      motion.removeEventListener('change', updateTimer);
      document.removeEventListener('visibilitychange', updateTimer);
    };
  }, [playing, canScroll]);
  const servicePhotos: Record<string, string> = {
    '/stock': 'showroom.avif',
    '/enquire?type=part_exchange': 'part-exchange.avif',
    '/warranty': 'warranty.avif',
    '/contact': 'contact.avif',
  };
  const links = serviceLinks(settings, enquiriesEnabled);
  return <div className="pre-home" data-testid="prestige-homepage">
    <section className="pre-hero">
      <div className="pre-hero-copy">
        <p>{settings.identity.name}</p>
        <h1>Find your next car</h1>
        <p>Browse our current stock and arrange a visit to the showroom.</p>
        <Link className="pre-button pre-button-dark" href={stock}>View stock <ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
      <svg className="pre-hero-image" viewBox="0 0 1280 960" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <image href={asset + '/photo/hero.webp'} width={1280} height={960} />
        <rect x="452" y="670" width="140" height="34" rx="4" fill="#090a0b" />
        {isMultiChoiceWebsite() && <image href="/brand/multi-choice-motors/multi-choice-wordmark-white.svg" x="464" y="675" width="116" height="24" />}
      </svg>
    </section>
    <section className="pre-finder" aria-label="Stock finder">
      <div className="pre-wrap pre-finder-inner">
        <div className="pre-finder-switch" role="group" aria-label="Search options">
          <button type="button" aria-pressed={finderMode === 'stock'} onClick={() => setFinderMode('stock')}><Search size={17} aria-hidden="true" /> Find a vehicle</button>
          {allowSell && <button type="button" aria-pressed={finderMode === 'sell'} onClick={() => setFinderMode('sell')}>Sell your vehicle</button>}
        </div>
        {finderMode === 'stock' || !allowSell ? <form onSubmit={event => {
        event.preventDefault();
        const query = new URLSearchParams();
        if (make) query.set('make', make);
        if (model) query.set('model', model);
        if (min) query.set('minPrice', min);
        if (max) query.set('maxPrice', max);
        navigate(query.size ? `${stock}?${query}` : stock);
      }}>
        <label>Make<select value={make} onChange={event => { setMake(event.target.value); setModel(''); }}><option value="">All makes</option>{makes.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Model<select value={model} onChange={event => setModel(event.target.value)}><option value="">All models</option>{models.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Min price<select value={min} onChange={event => { const value = event.target.value; setMin(value); if (max && Number(max) < Number(value)) setMax(''); }}><option value="">Any price</option>{[2500, 5000, 10000, 15000, 20000].map(value => <option key={value} value={value}>{formatPrice(value, 'GBP')}</option>)}</select></label>
        <label>Max price<select value={max} onChange={event => setMax(event.target.value)}><option value="">Any price</option>{[5000, 10000, 15000, 20000, 30000].filter(value => value >= Number(min)).map(value => <option key={value} value={value}>{formatPrice(value, 'GBP')}</option>)}</select></label>
        <div className="pre-finder-actions">
          <button className="pre-button" type="submit" disabled={isLoading || Boolean(error)}>
            {isLoading || error ? 'Search stock' : `Show ${matchCount} ${matchCount === 1 ? 'car' : 'cars'}`}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => { setMake(''); setModel(''); setMin(''); setMax(''); }}>Clear all</button>
        </div>
      </form> : <form className="pre-sell-form" onSubmit={event => {
        event.preventDefault();
        const reg = registration.replace(/[\s-]/g, '').toUpperCase();
        if (!isUKNumberPlate(reg)) { setRegistrationError(true); return; }
        navigate('/enquire?' + new URLSearchParams({ type: 'part_exchange', reg }));
      }}>
        <label>Your registration<input required maxLength={10} placeholder="AB12 CDE" autoCapitalize="characters" autoComplete="off" spellCheck={false} name="registration" value={registration} aria-invalid={registrationError || undefined} onChange={event => { setRegistration(event.target.value.toUpperCase()); setRegistrationError(false); }} /></label>
        <button type="submit" className="pre-button">Request a valuation <ArrowRight size={17} aria-hidden="true" /></button>
        {registrationError && <p role="alert">Enter a complete UK registration.</p>}
      </form>}
      </div>
    </section>
    <section className="pre-wrap pre-featured" aria-labelledby="pre-stock">
      <div className="pre-section-heading"><h2 id="pre-stock">Featured cars</h2><Link href={stock}>All stock <ArrowRight size={16} aria-hidden="true" /></Link></div>
      {isLoading && <p role="status">Loading current stock…</p>}
      {error && <p role="status">Stock is temporarily unavailable. <Link href="/contact">Contact the showroom</Link>.</p>}
      {!isLoading && !error && !featured.length && <p>No cars with photographs are listed. <Link href={stock}>Browse current stock</Link>.</p>}
      <div ref={featuredRail} onFocusCapture={() => setPlaying(false)} onPointerEnter={() => setPlaying(false)} className="pre-featured-grid" aria-label="Featured cars">{featured.map(car => <PrestigeCard key={car.id} car={car} />)}</div>
      {canScroll && <div className="pre-featured-controls">
        <button type="button" aria-label="Previous featured cars" onClick={() => { setPlaying(false); moveFeatured(-1); }}><ChevronLeft size={21} aria-hidden="true" /></button>
        <button className="pre-carousel-play" type="button" aria-label={playing ? 'Pause featured cars' : 'Play featured cars'} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
        <button type="button" aria-label="Next featured cars" onClick={() => { setPlaying(false); moveFeatured(1); }}><ChevronRight size={21} aria-hidden="true" /></button>
      </div>}
    </section>
    {(makes.length > 0 || bodyTypes.length > 0) && <section className="pre-explore"><div className="pre-wrap">
      <div className="pre-section-heading"><h2>Browse stock by</h2><div className="pre-switch">
        <button type="button" aria-pressed={browseBy === 'make'} onClick={() => setBrowseBy('make')}>Make</button>
        <button type="button" aria-pressed={browseBy === 'bodyType'} onClick={() => setBrowseBy('bodyType')}>Body type</button>
      </div></div>
      <div className="pre-browse-track">{(browseBy === 'make' ? makes : bodyTypes).map(value => {
        const key = value.toLowerCase();
        const makeImage = browseBy === 'make' && (suppliedMakes.has(key) ? `${asset}/photo/${key}.webp` : getMakeLogoSrc(value));
        const bodyImage = browseBy === 'bodyType' && (key === 'hatchback' || key === 'suv');
        return <Link href={stock + '?' + new URLSearchParams({ [browseBy]: value })} key={value}>
          {(makeImage || bodyImage) && <img src={makeImage || `${asset}/photo/${key}.png`} alt="" width={48} height={35} loading="lazy" />}
          {value}
        </Link>;
      })}</div>
    </div></section>}
    <section className="pre-wrap pre-links" aria-label="Showroom services">
      {links.map(([name, href]) => <Link href={href} key={href}>
        <img src={asset + '/photo/' + servicePhotos[href]} alt="" loading="lazy" />
        <span>{name}<ArrowRight size={19} aria-hidden="true" /></span>
      </Link>)}
    </section>
    {multiChoiceHomeSections(settings).delivery && <section className="pre-wrap pre-delivery" id="delivery">
      <h2>{settings.delivery?.title || 'Delivery'}</h2>
      {settings.delivery?.description && <p>{settings.delivery.description}</p>}
      <Link className="pre-button" href={enquiriesEnabled ? getEnquiryHref('general', undefined, 'I would like to ask about delivery.') : '/contact'}>Ask about delivery</Link>
    </section>}
  </div>;
}
