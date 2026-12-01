import { AbazaSymbol } from '@/components/website-templates/abaza-assets';
import { useEffect, useId, useRef, useState, type Dispatch, type FormEvent, type SetStateAction, type PointerEvent, type TouchEvent, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { vehicleDetailPath } from '@workspace/vehicle-meta';
import { formatRegistrationPlate } from '@/lib/registration-display';
import type { DealerSettings } from '@workspace/api-client-react';
import type { DealerConfig } from '@/config/dealer';
import type { Car as StockCar } from '@/lib/stock-context';
import type { FilterState } from './filters';
import { MultiBodyShape } from './multi-body-shape';
import { MakeLogo } from './make-logo';
import { AiCarFinder } from './ai-car-finder';
import { DeliveryEstimator } from './delivery-estimator';
import { ShowroomPhoto } from './showroom-photo';
import { ShoreDriveHeroPhoto, shoreDriveForecourtPhoto } from './shore-drive-hero-photo';
import { UKNumberPlate } from './uk-number-plate';
import { VehicleSellingPoints } from './vehicle-selling-points';
import { ArrowLeftRight, ArrowRight, ArrowUpRight, Calendar, Camera, Car, ChevronDown, ChevronLeft, ChevronRight, Handshake, MapPin, Mail, Phone, Search, ShieldCheck, Smile, Tag, CircleCheck, Truck } from 'lucide-react';
import { SiWhatsapp } from './icons';
import { MultiHomeReviews } from './multi-home-reviews';
import { MultiHomeVisit } from './multi-home-visit';
import { getEnquiryHref, getPhoneHref, getWhatsAppHref, recordContactIntent } from '@/lib/cta-helpers';
import { dealershipLocation } from '@/lib/dealership-location';
import { warrantySummary } from '@/lib/dealership-customer-copy';
import { bodyTypeKey, stockBodyTypes } from '@/lib/body-types';
import { stockBudgetOptions } from '@/lib/stock-budget-options';
import { normaliseStockYear } from '@/features/stock-search/types';
import { homepageFeaturedCars } from '@/lib/homepage-featured-cars';
import { formatMileage, formatPhoneDisplay, formatPrice, getThumbnailUrl, vehicleDisplayTitle, vehicleRegistration } from '@/lib/utils';
import { responsiveVehicleImage, retryOriginalImage } from '@/lib/responsive-vehicle-image';
import { trackEvent } from '@/lib/analytics';
import { deliveryPriceQualification } from '@/lib/delivery-estimate';
import { clearHomepagePartExchangeLookup, homepagePartExchangeIntentVersion, prepareHomepagePartExchange, retainHomepagePartExchangeLookup } from '@/lib/homepage-part-exchange';
import { lookupPartExchangeCar } from '@/lib/part-exchange-lookup';
import { normaliseExchangeRegistration } from '@/lib/part-exchange-autofill';
import { multiChoiceHomeSections, multiChoiceReviews, multiChoiceReviewsUrl } from '@/lib/multi-choice-home-sections';
import { customerDefaultCopy, websiteText } from '@/lib/website-content';
import { isMultiChoiceWebsite } from '@/lib/multi-home-scope';
import { isShoreDriveWebsite } from '@/lib/shore-drive-wordmark';
import './multi-choice-homepage.css';
import { selectedWebsiteTemplate } from '@/lib/website-template';
import { CustomerTemplateHomeHero } from './website-templates/home-hero';
import { GrandTouringHomepage } from './website-templates/grand-touring-home';
import { AutoDealHomeHero } from './website-templates/auto-deal-home';
import './website-templates/brierfield.css';
import { AbazaHomeIntro } from './website-templates/abaza-home';
import './website-templates/abaza.css';
import './website-templates/abaza-layout.css';
import { RegentLaneHero, RegentLaneVisitFeature } from './website-templates/regent-lane-home';

type HomeSettings = DealerConfig & Partial<Pick<DealerSettings, 'testDriveBooking'>>;
type Props = { settings: HomeSettings; cars: StockCar[]; isLoading: boolean; error: string | null; publicEnquiriesEnabled: boolean; filters: FilterState; setFilters: Dispatch<SetStateAction<FilterState>>; onSearch: (filters: FilterState) => void };

function PartExchangeStart({ id }: { id: string }) {
  const [, navigate] = useLocation();
  const [registration, setRegistration] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [lookupFailed, setLookupFailed] = useState(false);
  const currentPlate = useRef(''), request = useRef<AbortController | null>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function cancel() { request.current?.abort(); request.current = null; clearTimeout(timer.current); }
  useEffect(() => cancel, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (request.current) return;
    clearHomepagePartExchangeLookup();
    if (!prepareHomepagePartExchange(registration)) { setError('Enter your complete UK registration to continue.'); return; }
    const plate = normaliseExchangeRegistration(registration), controller = new AbortController(), intent = homepagePartExchangeIntentVersion();
    request.current = controller;
    setError(''); setLookupFailed(false); setBusy(true);
    const active = () => request.current === controller && !controller.signal.aborted && currentPlate.current === plate && homepagePartExchangeIntentVersion() === intent;
    timer.current = setTimeout(() => {
      if (request.current !== controller) return;
      const showError = active();
      cancel(); setBusy(false);
      if (showError) { setLookupFailed(true); setError('We couldn’t find your car. Try again or enter the details manually.'); }
    }, 12_000);
    try {
      const details = await lookupPartExchangeCar(plate, controller.signal);
      if (!active()) return;
      retainHomepagePartExchangeLookup(details);
      trackEvent('showroom_filter_applied', { source: 'homepage_part_exchange', preset: 'part_exchange', filter_count: 0 });
      navigate('/enquire?type=part_exchange');
    } catch {
      if (active()) { setLookupFailed(true); setError('We couldn’t find your car. Try again or enter the details manually.'); }
    } finally {
      if (request.current === controller) { clearTimeout(timer.current); request.current = null; setBusy(false); }
    }
  }
  return <form className="mh-px-form" aria-label={id === 'hero' ? 'Start part exchange' : 'Part-exchange valuation'} aria-busy={busy} onSubmit={submit}>
    <label><span>Your registration</span><UKNumberPlate value={registration} editable showFlag onChange={value => { cancel(); currentPlate.current = normaliseExchangeRegistration(value); clearHomepagePartExchangeLookup(); setRegistration(value); setError(''); setBusy(false); setLookupFailed(false); }} testId={`homepage-px-plate-${id}`} inputTestId={`homepage-px-registration-${id}`} /></label>
    <button className="mh-button" type="submit" disabled={busy}>{busy ? 'Finding your car…' : 'Find my car'}<ArrowRight size={17} /></button>
    {(busy || error) && <div className="mh-px-feedback" aria-live="polite" aria-atomic="true">{busy && <p role="status">Checking your car…</p>}{error && <p role="alert">{error}</p>}{lookupFailed && <button className="mh-text-link" type="button" onClick={() => { cancel(); clearHomepagePartExchangeLookup(); if (prepareHomepagePartExchange(registration)) navigate('/enquire?type=part_exchange&manual=true'); }}>Enter details manually<ArrowRight size={16} /></button>}</div>}
  </form>;
}

function StockSearch({ cars, isLoading, error, filters, setFilters, onSearch, abaza = false, autoDeal = false, partExchangeLink = false }: Pick<Props, 'cars' | 'isLoading' | 'error' | 'filters' | 'setFilters' | 'onSearch'> & { abaza?: boolean; autoDeal?: boolean; partExchangeLink?: boolean }) {
  const choices = (field: 'make' | 'model') => [...new Set(cars.filter(car => field !== 'model' || car.make === filters.make).map(car => car[field]).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b));
  const makes = choices('make'), models = choices('model');
  const orphanModel = Boolean(filters.model && !filters.make), modelHelpId = useId();
  const savedLabel = isLoading || error ? 'saved choice' : 'not in current stock';
  const matches = cars.filter(car => (!filters.make || car.make === filters.make) && (!filters.model || car.model === filters.model) && (!abaza || !filters.minPrice || (car.price != null && car.price >= Number(filters.minPrice))) && (!filters.maxPrice || (car.price != null && car.price > 0 && car.price <= Number(filters.maxPrice)))).length;
  const year = filters.year || '';
  const years = autoDeal ? [...new Set(cars.map(car => normaliseStockYear(car.year)).filter(Boolean))].sort((a, b) => Number(b) - Number(a)) : [];
  const update = (field: 'make' | 'model' | 'minPrice' | 'maxPrice' | 'bodyType' | 'year', value: string) => setFilters(current => ({ ...current, [field]: value, ...(field === 'make' ? { model: '' } : {}) }));
  const moreSearch = <Link href="/stock" className="mh-search-more">More search options<ArrowRight size={15} aria-hidden="true" /></Link>;
  return <form className="mh-buy-form" aria-label="Search used cars" onSubmit={event => { event.preventDefault(); if (orphanModel) return; const includeDesktopFields = autoDeal && !window.matchMedia?.('(max-width: 767px)').matches; onSearch({ ...filters, make: filters.make, model: filters.model, maxPrice: filters.maxPrice, minPrice: abaza ? filters.minPrice || '' : '', fuel: '', transmission: '', bodyType: includeDesktopFields ? filters.bodyType || '' : '', year: includeDesktopFields ? year : '', search: '', ulez: false, sort: '' }); }}>
    <div className="mh-search-fields">
      {autoDeal && <label className="ad-search-desktop">
        <span>Body type</span>
        <span className="mh-search-select">
          <select value={filters.bodyType || ''} onChange={event => update('bodyType', event.target.value)} disabled={isLoading}>
            <option value="">Any body</option>
            {stockBodyTypes(cars).map(({ label }) => <option key={label}>{label}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </label>}
      <label>
        <span>Make</span>
        <span className="mh-search-select">
          <select aria-label={abaza ? "Make" : undefined} value={filters.make} onChange={event => update('make', event.target.value)} disabled={isLoading}>
            <option value="">Any make</option>
            {filters.make && !makes.includes(filters.make) && <option value={filters.make}>{filters.make} ({savedLabel})</option>}
            {makes.map(value => <option key={value}>{value}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </label>
      <label>
        <span>Model</span>
        <span className="mh-search-select">
          <select aria-label={abaza ? "Model" : undefined} value={filters.model} onChange={event => update('model', event.target.value)} disabled={isLoading || (!filters.make && !filters.model)} aria-describedby={orphanModel || !filters.make ? modelHelpId : undefined}>
            <option value="">{!autoDeal && !isLoading && !filters.make && !orphanModel ? 'Pick a make' : 'Any model'}</option>
            {filters.model && !models.includes(filters.model) && <option value={filters.model}>{filters.model} ({orphanModel ? 'choose a make' : savedLabel})</option>}
            {models.map(value => <option key={value}>{value}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </label>
      {autoDeal && <label className="ad-search-desktop">
        <span>Year</span>
        <span className="mh-search-select">
          <select value={year} onChange={event => update('year', event.target.value)} disabled={isLoading}>
            <option value="">Any year</option>
            {year && !years.includes(year) && <option value={year}>{year} ({savedLabel})</option>}
            {years.map(value => <option key={value}>{value}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </label>}
      {abaza && <label className="mh-search-budget"><span>Minimum price</span><span className="mh-search-select">
        <select aria-label="Minimum price" value={filters.minPrice || ''} onChange={e=>update('minPrice',e.target.value)} disabled={isLoading}><option value="">No minimum</option>{stockBudgetOptions(cars,filters.minPrice || '').map(price=><option key={price} value={price}>{formatPrice(price)}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></span></label>}
      <label className="mh-search-budget">
        <span>{autoDeal ? 'Max price' : 'Maximum price'}</span>
        <span className="mh-search-select">
          <select aria-label={abaza ? "Maximum price" : undefined} value={filters.maxPrice} onChange={event => update('maxPrice', event.target.value)} disabled={isLoading}>
            <option value="">Any price</option>
            {stockBudgetOptions(cars, filters.maxPrice).map(price => <option key={price} value={price}>{formatPrice(price)}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </label>
      <button className="mh-button" type="submit" disabled={isLoading || orphanModel}><Search size={18} aria-hidden="true" />{isLoading ? 'Loading cars…' : error ? 'Browse stock' : autoDeal ? 'Find cars' : `Search ${matches} ${matches === 1 ? 'car' : 'cars'}`}</button>
    </div>
    {!filters.make && !orphanModel && <span id={modelHelpId} className="sr-only">Choose a make to select a model.</span>}
    {orphanModel && <p className="mh-small" id={modelHelpId} role="status">Choose a make or clear the saved model before searching.</p>}
    {error && <p className="mh-small" role="status">Stock couldn’t load. Open our stock page to try again.</p>}
    {partExchangeLink ? <div className="regent-search-links">
      {moreSearch}
      <a href="#part-exchange" className="mh-search-more">Part exchange<ArrowLeftRight size={15} aria-hidden="true" /></a>
    </div> : !abaza && moreSearch}
  </form>;
}

function FeaturedCard({ car, showSellingPoints }: { car: StockCar; showSellingPoints: boolean }) {
  const photo = getThumbnailUrl(car), [failedSrc, setFailedSrc] = useState('');
  const href = vehicleDetailPath(car);
  const registration = vehicleRegistration(car);
  const photoCount = Number.isInteger(car.imageCount) && Number(car.imageCount) > 0 ? Number(car.imageCount) : car.images?.length || (photo ? 1 : 0);
  const opened = () => trackEvent('vehicle_opened', { source: 'showroom', layout: 'card' });
  const price = typeof car.price === 'number' && Number.isFinite(car.price) && car.price > 0 ? formatPrice(car.price, car.currency) : 'Price on request';
  const priceQualification = price === 'Price on request' ? null : deliveryPriceQualification(car.priceType);
  const priceNote = priceQualification ? priceQualification.includes('excludes VAT') ? 'Excludes VAT' : 'Confirm the full price with us' : car.priceType && /vat/i.test(car.priceType) ? car.priceType : null;
  return <article className="mh-car-card" aria-label={vehicleDisplayTitle(car)}>
    <Link className="mh-car-photo" href={href} onClick={opened} aria-label={`View ${vehicleDisplayTitle(car)}`}>{photo && failedSrc !== photo ? <img src={photo} {...responsiveVehicleImage(photo, '(min-width: 1280px) 300px, (min-width: 640px) 45vw, 85vw')} width={640} height={480} loading="lazy" decoding="async" referrerPolicy="no-referrer" alt={vehicleDisplayTitle(car)} onError={event => { if (!retryOriginalImage(event.currentTarget)) setFailedSrc(photo); }} /> : <span><Car size={40} />Photograph unavailable</span>}</Link>
    <div className="mh-car-copy"><h3><Link href={href} onClick={opened}>{vehicleDisplayTitle(car)}</Link></h3>{(car.variant || car.trim) && <p className="mh-car-variant">{car.variant || car.trim}</p>}
      {(registration || photoCount > 0) && <div className="mh-car-reference">
        {registration && <span className="mh-car-registration" aria-label={`Registration ${formatRegistrationPlate(registration)}`}>{formatRegistrationPlate(registration)}</span>}
        {photoCount > 0 && <span className="mh-car-photo-count"><Camera size={14} aria-hidden="true" />{photoCount} {photoCount === 1 ? 'photo' : 'photos'}</span>}
      </div>}
      <ul className="mh-car-specs" aria-label="Vehicle details">{[car.year, car.mileage != null ? formatMileage(car.mileage) : null, car.transmission, car.fuel].filter(Boolean).map((fact, index) => <li key={index}>{fact}</li>)}</ul>
      {showSellingPoints && <VehicleSellingPoints car={car} compact omitMileage />}
      <div className="mh-car-price"><strong>{price}</strong>{priceNote && <span>{priceNote}</span>}{car.inventoryStatus === 'reserved' && <span>Reserved</span>}</div>
    </div>
    <Link className="mh-car-link" href={href} onClick={opened}>View car<ArrowRight size={17} /></Link>
  </article>;
}

function FindByMake({ makes, heading = 'Find by Make', initialCount = 12, darkLogos = false }: { makes: string[]; heading?: string; initialCount?: number; darkLogos?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const visible = expanded ? makes : makes.slice(0, initialCount);
  useEffect(() => { if (makes.length <= initialCount) setExpanded(false); }, [makes.length, initialCount]);
  return <section className="mh-section mh-makes" aria-labelledby="mh-makes-heading">
    <h2 id="mh-makes-heading">{heading}</h2>
    <div id={id}>{visible.map(name => <Link key={name} href={`/stock?make=${encodeURIComponent(name)}`} aria-label={`Used ${name}`}>
      <MakeLogo make={name} darkSurface={darkLogos} size={24} className="mh-make-logo" /><span>{name}</span>
    </Link>)}</div>
    {makes.length > initialCount && <button type="button" className="mh-text-link mh-makes-toggle" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)}>{expanded ? 'Show fewer makes' : `Show all ${makes.length} makes`}<ChevronDown size={16} aria-hidden="true" /></button>}
  </section>;
}

/** A swipe scrolls the rail; only a deliberate tap opens a vehicle. */
function useRailLinkGuard() {
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const touch = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressUntil = useRef(0);
  const move = (gesture: typeof pointer.current, x: number, y: number) => { if (gesture && Math.hypot(x - gesture.x, y - gesture.y) >= 10) gesture.moved = true; };
  const finish = (gesture: typeof pointer.current) => { if (gesture?.moved) suppressUntil.current = Date.now() + 800; };
  const finishPointer = (event: PointerEvent<HTMLDivElement>) => { if (pointer.current?.id !== event.pointerId) return; move(pointer.current, event.clientX, event.clientY); finish(pointer.current); pointer.current = null; };
  const finishTouch = (event: TouchEvent<HTMLDivElement>) => {
    const end = Array.from(event.changedTouches).find(item => item.identifier === touch.current?.id);
    if (end) move(touch.current, end.clientX, end.clientY);
    if (event.touches.length) return;
    finish(touch.current); touch.current = null;
  };
  return {
    onPointerDownCapture: (event: PointerEvent<HTMLDivElement>) => { suppressUntil.current = 0; if (event.pointerType === 'touch' && touch.current) return; pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }; },
    onPointerMoveCapture: (event: PointerEvent<HTMLDivElement>) => { if (pointer.current?.id === event.pointerId) move(pointer.current, event.clientX, event.clientY); },
    onPointerUpCapture: finishPointer,
    onPointerCancelCapture: (event: PointerEvent<HTMLDivElement>) => { if (pointer.current?.id === event.pointerId) pointer.current.moved = true; finishPointer(event); },
    onTouchStartCapture: (event: TouchEvent<HTMLDivElement>) => { suppressUntil.current = 0; pointer.current = null; if (touch.current && event.touches.length > 1) { touch.current.moved = true; return; } const first = event.touches[0]; if (first) touch.current = { id: first.identifier, x: first.clientX, y: first.clientY, moved: event.touches.length > 1 }; },
    onTouchMoveCapture: (event: TouchEvent<HTMLDivElement>) => { if (touch.current && event.touches.length !== 1) touch.current.moved = true; const current = Array.from(event.touches).find(item => item.identifier === touch.current?.id); if (current) move(touch.current, current.clientX, current.clientY); },
    onTouchEndCapture: finishTouch,
    onTouchCancelCapture: (event: TouchEvent<HTMLDivElement>) => { if (touch.current) touch.current.moved = true; finishTouch(event); },
    onClickCapture: (event: MouseEvent<HTMLDivElement>) => { if (event.detail !== 0 && Date.now() < suppressUntil.current) { event.preventDefault(); event.stopPropagation(); } },
  };
}

function FeaturedStock({ cars, isLoading, error, enabled, heading, bodyType, categories, showSellingPoints }: { cars: StockCar[]; isLoading: boolean; error: string | null; enabled: boolean; heading: string; bodyType?: string; categories?: ReactNode; showSellingPoints: boolean }) {
  const rail = useRef<HTMLDivElement>(null), gesture = useRailLinkGuard(), railId = useId();
  const [position, setPosition] = useState({ first: 0, last: 0, previous: false, next: cars.length > 1 });
  const update = () => {
    const element = rail.current;
    if (!element || !element.clientWidth) return;
    const bounds = element.getBoundingClientRect();
    const visible = Array.from(element.children).map((child, index) => ({ index, rect: child.getBoundingClientRect() }))
      .filter(({ rect }) => rect.right > bounds.left + 1 && rect.left < bounds.left + element.clientWidth - 1);
    const next = { first: visible[0]?.index ?? 0, last: visible.at(-1)?.index ?? 0,
      previous: element.scrollLeft > 1, next: element.scrollLeft < element.scrollWidth - element.clientWidth - 1 };
    setPosition(current => Object.keys(next).every(key => current[key as keyof typeof current] === next[key as keyof typeof next]) ? current : next);
  };
  useEffect(() => {
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    if (rail.current) observer?.observe(rail.current);
    window.addEventListener('resize', update);
    return () => { observer?.disconnect(); window.removeEventListener('resize', update); };
  }, [cars, isLoading, error, enabled]);
  const goTo = (index: number) => {
    const element = rail.current, target = element?.children[Math.max(0, Math.min(cars.length - 1, index))];
    if (!element || !target) return;
    const left = target.getBoundingClientRect().left - element.getBoundingClientRect().left + element.scrollLeft;
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (typeof element.scrollTo === 'function') element.scrollTo({ left, behavior });
    else { element.scrollLeft = left; update(); }
  };
  if (!enabled) return null;
  const stockHref = bodyType ? `/stock?bodyType=${encodeURIComponent(bodyType)}` : '/stock';
  return <section className="mh-section mh-featured" aria-labelledby="mh-featured-heading"><div className="mh-section-title"><div><h2 id="mh-featured-heading">{heading}</h2><p>A closer look at our current stock.</p></div><Link href={stockHref} className="mh-text-link">{bodyType ? 'View matching cars' : 'View all cars'}<ArrowRight size={18} /></Link></div>
    {categories}
    {isLoading ? <p role="status" className="mh-empty">Loading featured cars…</p> : error ? <div role="status" className="mh-empty"><h3>Stock is temporarily unavailable</h3><p>Please try the stock page again, or contact us about a car.</p><Link href="/stock" className="mh-text-link">Browse stock</Link></div> : cars.length ? <><div key={bodyType} id={railId} className="mh-stock-rail" role="group" ref={rail} {...gesture} tabIndex={0} aria-label={bodyType ? `${bodyType} cars; scroll for more` : 'Featured cars; scroll for more'} onScroll={update} onKeyDown={event => {
      if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      goTo(event.key === 'Home' ? 0 : event.key === 'End' ? cars.length - 1 : position.first + (event.key === 'ArrowLeft' ? -1 : 1));
    }}>{cars.map(car => <FeaturedCard key={car.id} car={car} showSellingPoints={showSellingPoints} />)}</div>{cars.length > 1 && <div className="mh-carousel-controls"><button type="button" onClick={() => goTo(position.first - 1)} aria-label="Previous featured cars" aria-controls={railId} disabled={!position.previous}><ChevronLeft size={20} /></button><span aria-live="polite">{position.first + 1}{position.last > position.first ? `–${position.last + 1}` : ''} of {cars.length} cars</span><button type="button" onClick={() => goTo(position.first + 1)} aria-label="Next featured cars" aria-controls={railId} disabled={!position.next}><ChevronRight size={20} /></button></div>}</> : <div className="mh-empty"><h3>No featured cars to show right now</h3><p>Ask us what’s coming into stock.</p><Link href="/contact" className="mh-text-link">Contact the showroom</Link></div>}
  </section>;
}

/** Shared public homepage; every dealership supplies its own published content. */
export function DealershipHomepage({ settings, cars: suppliedCars, isLoading, error, publicEnquiriesEnabled, filters, setFilters, onSearch }: Props) {
  const multiChoice = isMultiChoiceWebsite();
  const cars = suppliedCars.filter(car => !['sold', 'archived', 'hidden', 'withdrawn'].includes(String(car.inventoryStatus).toLowerCase()));
  const sections = multiChoiceHomeSections(settings);
  const [tab, setTab] = useState<'buy' | 'px'>('buy');
  const tabId = useId(), tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const deliveryFaq = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const revealDelivery = () => { if (window.location.hash === '#delivery' && deliveryFaq.current) deliveryFaq.current.open = true; };
    revealDelivery();
    window.addEventListener('hashchange', revealDelivery);
    return () => window.removeEventListener('hashchange', revealDelivery);
  }, [sections.delivery]);
  useEffect(() => { if (!sections.partExchange) setTab('buy'); }, [sections.partExchange]);
  const featured = homepageFeaturedCars(cars, settings.featuredVehicleIds);
  const [exploreType, setExploreType] = useState('');
  const configuredPhoto = settings.presentation?.heroImageUrl;
  // Replace only the existing Multi-Choice forecourt artwork; later staff-selected photos stay authoritative.
  const cutout = multiChoice && Boolean(configuredPhoto?.includes('/api/website-assets/12f86896-51f9-4e38-be24-b8ab5d243c9c'));
  const shoreDrivePhoto = isShoreDriveWebsite() && [shoreDriveForecourtPhoto, `https://shoredrive.uk${shoreDriveForecourtPhoto}`, `https://www.shoredrive.uk${shoreDriveForecourtPhoto}`].includes(configuredPhoto ?? '');
  const photo = cutout ? '/brand/multi-choice-motors/hero-cars-1200.webp' : configuredPhoto || getThumbnailUrl(featured.find(car => getThumbnailUrl(car)) || cars.find(car => getThumbnailUrl(car)));
  const types = stockBodyTypes(cars), makes = [...new Set(cars.map(car => car.make).filter((make): make is string => Boolean(make)))].sort((a, b) => a.localeCompare(b));
  const reviews = multiChoiceReviews(settings), reviewsUrl = multiChoiceReviewsUrl(settings);
  const phone = getPhoneHref(settings), whatsapp = getWhatsAppHref(undefined, settings);
  const location = dealershipLocation(settings.address);
  const city = location.isSample ? '' : settings.address?.city?.trim();
  const locationHeadline = city && `Used cars in ${city}`;
  const headline = customerDefaultCopy(settings.hero.copy, multiChoice && locationHeadline ? locationHeadline : 'Used cars for sale', [
    'Find Your Next Car',
    'Find your next car.', 'Find your next car',
  ]);
  const heroLocation = [headline !== locationHeadline && locationHeadline, multiChoice && 'Visits by appointment'].filter(Boolean).join(' · ');
  const canBook = settings.testDriveBooking?.enabled === true;
  const deliveryEnquiry = publicEnquiriesEnabled
    ? getEnquiryHref('general', undefined, 'Could you confirm delivery availability and cost for my postcode?')
    : '/contact';
  const warranty = warrantySummary(settings, multiChoice);
  // Dealer-approved homepage wording; published Settings content still takes precedence.
  const defaultReasons = multiChoice ? [
    ...(sections.warranty ? [{ title: 'Warranty', text: warranty, Icon: ShieldCheck }] : []),
    { title: 'Multipoint inspection', text: 'We inspect each car before it goes on sale.', Icon: CircleCheck },
    { title: 'Visits by appointment', text: 'Arrange a viewing or test drive at our showroom.', Icon: Calendar },
  ] : [
    ...(sections.warranty ? [{ title: 'Warranty', text: warranty, Icon: ShieldCheck }] : []),
    ...(canBook ? [{ title: 'Test drives', text: 'Book a time to see and drive the car.', Icon: Calendar }] : []),
  ];
  const reasonIcon = (text: string) => /warrant|cover|protect/i.test(text) ? ShieldCheck : /deliver|transport/i.test(text) ? Truck : /price|value|budget/i.test(text) ? Tag : /inspect|check|prepar/i.test(text) ? CircleCheck : /exchange|trade|hagg/i.test(text) ? Handshake : /visit|location|hayes/i.test(text) ? MapPin : /test drive|appointment/i.test(text) ? Calendar : Smile;
  const providedReasons = (settings.whyBuy ?? []).filter(reason => reason.title.trim() && reason.description.trim()).slice(0, 6).map(reason => (
    sections.warranty && /warranty/i.test(reason.title)
      ? { title: 'Warranty', text: warranty, Icon: ShieldCheck }
      : { title: reason.title, text: reason.description, Icon: reasonIcon(`${reason.title} ${reason.description}`) }
  ));
  const trustItems = !providedReasons.length ? (settings.trustItems ?? []).filter(item => item.trim()) : [];
  const reasons = providedReasons.length ? providedReasons : defaultReasons;
  const showReassurance = reasons.length > 0 || trustItems.length > 0;
  const faqs: Array<{ question: string; answer: string; href: string; label: string; id?: 'delivery' }> = [
    ...(sections.partExchange ? [{ question: 'Can I part-exchange my current car?', answer: 'Enter your registration and mileage. You can ask for a valuation before you choose another car.', href: '/enquire?type=part_exchange', label: 'Start a part-exchange enquiry' }] : []),
    ...(canBook ? [{ question: 'Can I arrange a test drive?', answer: 'Request a time online and wait for us to confirm it before travelling.', href: '/enquire?type=viewing', label: 'Choose a test-drive time' }] : []),
    ...(sections.warranty ? [{ question: 'What warranty is available?', answer: warranty, href: '/warranty', label: 'Warranty information' }] : []),
    ...(sections.delivery ? [{ id: 'delivery' as const, question: 'Can you deliver my car?', answer: customerDefaultCopy(settings.delivery?.description, settings.deliveryPricing?.enabled ? 'Enter your postcode for a delivery estimate.' : 'Ask us for a delivery quote for your postcode.', ['Customers may be able to have their vehicle delivered.']), href: deliveryEnquiry, label: 'Ask about delivery' }] : []),
    { question: 'Where can I see the car?', answer: location.isSample || !location.lines.length ? 'Contact us to confirm the showroom address and arrange your visit.' : `${settings.identity.name} is at ${location.lines.join(', ')}. Check our opening times and confirm your visit before travelling.`, href: sections.visit ? '#find-us' : '/contact', label: 'Plan your visit' },
  ];
  const template = selectedWebsiteTemplate(settings.presentation);
  const abaza = template === 'abaza';
  const brierfield = template === 'brierfield';
  const autoDeal = template === 'autodeal';
  const regentLane = template === 'regent-lane';
  const autoDealHeadline = customerDefaultCopy(headline, city ? `Used cars in ${city}` : 'Used cars for sale', ['Used cars for sale']);
  const searchCard = <div className="mh-search-card"><div role="tablist" aria-label="Buy or part exchange" className="mh-search-tabs" onKeyDown={event => { if (!sections.partExchange || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const index = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : tab === 'buy' ? 1 : 0; setTab(index ? 'px' : 'buy'); tabs.current[index]?.focus(); }}>
        <button type="button" ref={element => { tabs.current[0] = element; }} id={`${tabId}-buy-tab`} role="tab" aria-selected={tab === 'buy'} aria-controls={`${tabId}-buy`} tabIndex={tab === 'buy' ? 0 : -1} onClick={() => setTab('buy')}><Car size={17} aria-hidden="true" />Buy a car</button>
        {sections.partExchange && <button type="button" ref={element => { tabs.current[1] = element; }} id={`${tabId}-px-tab`} role="tab" aria-selected={tab === 'px'} aria-controls={`${tabId}-px`} tabIndex={tab === 'px' ? 0 : -1} onClick={() => setTab('px')}><ArrowLeftRight size={16} aria-hidden="true" />Part exchange</button>}
      </div><div role="tabpanel" id={`${tabId}-buy`} aria-labelledby={`${tabId}-buy-tab`} hidden={tab !== 'buy'}><StockSearch cars={cars} isLoading={isLoading} error={error} filters={filters} setFilters={setFilters} onSearch={onSearch} autoDeal={autoDeal} /></div>{sections.partExchange && <div role="tabpanel" id={`${tabId}-px`} aria-labelledby={`${tabId}-px-tab`} hidden={tab !== 'px'}><PartExchangeStart id="hero" /></div>}</div>;
  if (template === 'grand-touring') return <GrandTouringHomepage
    settings={settings} cars={cars} featured={featured} headline={headline}
    location={heroLocation || 'Browse our current cars and arrange a visit.'} photo={photo}
    search={<div className="mh-search-card"><StockSearch cars={cars} isLoading={isLoading} error={error} filters={filters} setFilters={setFilters} onSearch={onSearch} /></div>} isLoading={isLoading} error={error}
    makes={makes.length > 0 ? <FindByMake makes={makes} /> : null}
    reasons={showReassurance ? <><ul className="sr-home-reasons">{reasons.map(({ title, text, Icon }) => <li key={title}><Icon size={24} aria-hidden="true"/><div><h3>{title}</h3><p>{text}</p></div></li>)}</ul>{trustItems.length > 0 && <ul className="sr-home-trust">{trustItems.map(item => <li key={item}><CircleCheck size={18} aria-hidden="true"/>{item}</li>)}</ul>}</> : null}
    reviews={sections.reviews ? <MultiHomeReviews reviews={reviews} reviewsUrl={reviewsUrl} heading={settings.presentation?.websiteCopy?.reviewsHeading?.trim() || 'What our customers say'}/> : null}
    partExchange={sections.partExchange ? <PartExchangeStart id="strip"/> : null}
    bodyTypes={types.length > 0 ? <section aria-labelledby="sr-body-heading"><h2 id="sr-body-heading">Browse by body type</h2><div className="mh-body-grid">{types.map(type => <Link key={type.label} href={`/stock?bodyType=${encodeURIComponent(type.label)}`} aria-label={type.label}><MultiBodyShape type={type.label}/><span>{type.label}</span></Link>)}</div></section> : null}
    faqs={faqs.map(faq => ({ ...faq, extra: faq.id === 'delivery' && settings.deliveryPricing?.enabled ? <DeliveryEstimator expanded customerEnquiries={publicEnquiriesEnabled}/> : null }))}
    finder={<AiCarFinder cars={cars} collapsible/>}
    visit={sections.visit ? <MultiHomeVisit settings={settings}/> : null}
    contact={<div className="sr-home-contact-links">{phone && <a href={phone} onClick={() => recordContactIntent({ channel: 'call', source: 'homepage' })}><Phone size={22} aria-hidden="true"/><span>Call the showroom<strong>{formatPhoneDisplay(settings.contact.phone!)}</strong></span></a>}{settings.contact.email && <a href={`mailto:${settings.contact.email}`}><Mail size={22} aria-hidden="true"/><span>Email the team<strong>{settings.contact.email}</strong></span></a>}{whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => recordContactIntent({ channel: 'whatsapp', source: 'homepage' })}><SiWhatsapp size={22} aria-hidden="true"/><span>Message us<strong>WhatsApp</strong></span></a>}{!phone && !settings.contact.email && !whatsapp && <Link href="/contact" className="sr-button">Contact the showroom</Link>}</div>}
  />;
  const heroCars = [...featured, ...cars.filter(car => !featured.some(item => item.id === car.id))];
  const featuredEnabled = settings.presentation?.featuredEnabled !== false;
  const featuredHeading = websiteText(settings, 'featuredHeading');
  const exploreTypes = regentLane ? stockBodyTypes(featured).slice(0, 4) : [];
  const activeType = exploreTypes.find(type => type.label === exploreType)?.label ?? '';
  const featuredStock = <FeaturedStock
    cars={abaza ? featured.slice(0,8) : activeType ? featured.filter(car => bodyTypeKey(car.bodyType) === bodyTypeKey(activeType)) : featured}
    isLoading={isLoading} error={error} enabled={featuredEnabled} bodyType={activeType} showSellingPoints={!regentLane}
    categories={!isLoading && !error && exploreTypes.length > 1 && <div className="regent-explore-types" role="group" aria-label="Filter featured cars by body type">
      {['', ...exploreTypes.map(type => type.label)].map(label => <button key={label} type="button" aria-pressed={activeType === label} onClick={() => setExploreType(label)}>{label || 'All cars'}</button>)}
    </div>}
    heading={regentLane ? customerDefaultCopy(featuredHeading, 'Explore our cars', ['Featured cars']) : featuredHeading} />;
  const showroomServices = brierfield || abaza ? [
    ...(canBook && publicEnquiriesEnabled ? [{ title: 'Viewings', label: 'Arrange a visit', photo: 'viewing', href: '/enquire?type=viewing' }] : []),
    ...(sections.warranty ? [{ title: 'Warranty', label: 'Explore warranty', photo: 'seats', href: '/warranty' }] : []),
    ...(sections.partExchange && publicEnquiriesEnabled ? [{ title: 'Part exchange', label: 'Start a valuation', photo: 'interior', href: '/enquire?type=part_exchange' }] : []),
  ] : [];
  const reviewsSection = sections.reviews && <MultiHomeReviews reviews={reviews} reviewsUrl={reviewsUrl} heading={settings.presentation?.websiteCopy?.reviewsHeading?.trim() || 'What our customers say'} />;
  return <div className={`multi-home${autoDeal ? ' autodeal-home' : regentLane ? ' regent-lane-home' : ''}`} data-testid="multi-choice-homepage" data-dealership-homepage>
    {abaza ? <>
      <AbazaHomeIntro dealer={settings.identity.name} photo={cutout ? undefined : configuredPhoto || undefined} cars={heroCars}
        search={<StockSearch abaza cars={cars} isLoading={isLoading} error={error} filters={filters} setFilters={setFilters} onSearch={onSearch} />} />
      <section id="about" className="az-welcome"><img src={getThumbnailUrl(heroCars.find(car=>getThumbnailUrl(car))) || "/brand/abaza/photos/about.webp"} alt="" loading="lazy"/>
        <div><h2>Welcome to {settings.identity.name}</h2><p>{city ? 'Explore our used cars in '+city+'.' : 'Explore our used cars.'} Browse photographs, specifications and vehicle histories, or get in touch to arrange a viewing.</p>
        {reasons.slice(0,3).map(reason=><div key={reason.title}><h3>{reason.title}</h3><p>{reason.text}</p></div>)}<Link href="/contact">Contact the showroom</Link></div></section>
      {(reviews.length > 0 || reviewsUrl) && <div className="mh-container">{reviewsSection}</div>}
      {!error && makes.length > 0 && <div className="mh-container abaza-makes"><FindByMake makes={makes} heading="Search manufacturers" initialCount={8} darkLogos /></div>}
      {showroomServices.length > 0 && <nav className="abaza-services" aria-label="Showroom services">{showroomServices.map(service => <Link href={service.href} key={service.href}>
        <img src={'/brand/abaza/photos/' + service.photo + '.webp'} alt="" loading="lazy" width="960" height="540" /><span>{service.title}</span>
      </Link>)}</nav>}
      {featuredEnabled && <div className="mh-container">{featuredStock}</div>}
    </> : brierfield ? <>
      <section className="bf-hero" aria-labelledby="home-heading">
        {photo && <img className="bf-hero-photo" src={photo} alt="" fetchPriority="high" />}
        <div className="mh-container bf-hero-copy">
          <p className="bf-place">{city ? `Used cars in ${city}` : 'Used cars'}</p>
          <h1 id="home-heading" tabIndex={-1}>{settings.identity.name}<span aria-hidden="true">.</span></h1>
          {settings.presentation?.showHeroDescription && settings.hero.subcopy && <p>{settings.hero.subcopy}</p>}
          <div className="bf-actions">
            <Link href="/stock">Explore the stock</Link>
            {canBook && publicEnquiriesEnabled && <Link href="/enquire?type=viewing">Arrange a viewing</Link>}
          </div>
        </div>
      </section>
      <section className="bf-finder"><div className="mh-container"><h2>Find your next car</h2>
        <StockSearch cars={cars} isLoading={isLoading} error={error} filters={filters} setFilters={setFilters} onSearch={onSearch} />
      </div></section>
      {featuredEnabled && <div className="mh-container">{featuredStock}</div>}
      {!error && types.length > 0 && <section className="mh-container mh-section" aria-labelledby="bf-body-heading">
        <h2 id="bf-body-heading">Shop by body type</h2>
        <div className="mh-body-grid">{types.map(type =>
          <Link key={type.label} href={`/stock?bodyType=${encodeURIComponent(type.label)}`}><MultiBodyShape type={type.label} /><span>{type.label}</span></Link>
        )}</div>
      </section>}
      {showroomServices.length > 0 && <nav className="bf-services" aria-label="Showroom services">
        {showroomServices.map((service, index) => {
          const image = getThumbnailUrl(heroCars[index]);
          return <Link key={service.href} href={service.href}>
            {image && <img src={image} alt="" loading="lazy" />}
            <h2>{service.title}</h2><span>{service.label} ↗</span>
          </Link>;
        })}
      </nav>}
    </> : regentLane ? <RegentLaneHero
      headline={customerDefaultCopy(settings.hero.copy, 'Find your next car', ['Find Your Next Car', 'Find your next car.'])}
      place={[city, multiChoice && 'Visits by appointment'].filter(Boolean).join(' · ')}
      description={settings.presentation?.showHeroDescription ? settings.hero.subcopy : undefined}
      photo={configuredPhoto && photo ? { src: photo, alt: cutout ? `Cars from ${settings.identity.name}` : settings.presentation?.heroImageAlt || settings.identity.name, cutout, position: settings.presentation?.heroImagePosition } : undefined}
      cars={heroCars}
      search={<StockSearch cars={cars} isLoading={isLoading} error={error} filters={filters} setFilters={setFilters} onSearch={onSearch} partExchangeLink={sections.partExchange} />}
    /> : autoDeal ? <AutoDealHomeHero cars={heroCars} settings={settings} search={searchCard} headline={autoDealHeadline} announcement={settings.hero.announcement?.trim()} description={settings.presentation?.showHeroDescription ? settings.hero.subcopy : undefined} loading={isLoading} error={error} /> : template ? <CustomerTemplateHomeHero template={template} settings={settings} cars={heroCars} search={searchCard} headline={headline} loading={isLoading} error={error} publicEnquiriesEnabled={publicEnquiriesEnabled}/> : <section className="mh-hero" aria-labelledby="home-heading"><div className="mh-container mh-hero-grid"><div className="mh-hero-introduction">{settings.hero.announcement?.trim() && <p className="mh-announcement">{settings.hero.announcement}</p>}<h1 id="home-heading" tabIndex={-1}>{headline}</h1>{heroLocation && <p className="mh-hero-location">{heroLocation}</p>}{settings.presentation?.showHeroDescription && settings.hero.subcopy && <p>{settings.hero.subcopy}</p>}{photo && (shoreDrivePhoto ? <ShoreDriveHeroPhoto src={photo} /> : <ShowroomPhoto src={photo} alt={settings.presentation?.heroImageAlt || `${settings.identity.name} cars`} priority fit={cutout ? 'contain' : 'cover'} position={settings.presentation?.heroImagePosition} className={`mh-hero-photo${cutout ? ' mh-hero-photo--cutout' : ''}`} />)}</div>
      {searchCard}
    </div></section>}
    {autoDeal && !error && makes.length > 0 && <div className="ad-home-makes"><div className="mh-container"><FindByMake makes={makes} heading="Browse by make" /></div></div>}
    {regentLane && <>
      {!error && makes.length > 0 && <div className="regent-make-band"><div className="mh-container"><FindByMake makes={makes} heading="Browse by make" initialCount={6} /></div></div>}
      {featuredEnabled && <div className="regent-explore-band"><div className="mh-container">{featuredStock}</div></div>}
    </>}
    <div className="mh-container" id={showReassurance ? undefined : "about"}>
      {!regentLane && !autoDeal && !abaza && !error && makes.length > 0 && <FindByMake makes={makes} />}
      {!abaza && showReassurance && <section id="about" className="mh-section mh-reasons" aria-labelledby="home-reassurance-heading">
        {abaza && <img className="abaza-about-photo" src="/brand/abaza/photos/about.webp" width="961" height="497" loading="lazy" alt="" />}
        <h2 id="home-reassurance-heading" tabIndex={-1}>Buying from {settings.identity.name}</h2>
        {reasons.length > 0 && <ul className="mh-reasons-grid" aria-label="Reasons to choose us">{reasons.map(({ title, text, Icon }) => <li key={title}>
          <Icon size={22} aria-hidden="true" /><div><h3>{title}</h3><p>{text}</p></div>
        </li>)}</ul>}
        {trustItems.length > 0 && <ul className="mh-trust-items" aria-label="Dealership details">{trustItems.map(item => <li key={item}><CircleCheck size={18} aria-hidden="true" />{item}</li>)}</ul>}
      </section>}
      {!abaza && !regentLane && reviewsSection}
    </div>
    {regentLane && <>
      {sections.visit && <RegentLaneVisitFeature car={heroCars.find(car => car.inventoryStatus !== 'reserved' && Boolean(getThumbnailUrl(car)))} canBook={canBook && publicEnquiriesEnabled} city={city || undefined} />}
      {(reviews.length > 0 || reviewsUrl) && reviewsSection && <div className="regent-review-band"><div className="mh-container">{reviewsSection}</div></div>}
    </>}
    {!abaza && sections.partExchange && <section id="part-exchange" className="mh-px-strip"><div className="mh-container mh-px-strip-layout"><div><h2 id="part-exchange-heading" tabIndex={-1}>Part exchange</h2><p>Find your car by registration and ask us for a valuation.</p></div><PartExchangeStart id="strip" /></div></section>}
    <div className="mh-container">
      {!abaza && !brierfield && (!regentLane || !featuredEnabled) && !error && types.length > 0 && <section className="mh-section mh-body-types" aria-labelledby="mh-body-heading"><h2 id="mh-body-heading">Browse by body type</h2><div className="mh-body-grid">{types.map(type => <Link key={type.label} href={`/stock?bodyType=${encodeURIComponent(type.label)}`} aria-label={type.label}><MultiBodyShape type={type.label} /><span>{type.label}</span></Link>)}</div></section>}
      {!regentLane && !brierfield && !abaza && featuredStock}
      {!abaza && <AiCarFinder cars={cars} collapsible />}
      <section className="mh-section mh-faqs" aria-labelledby="mh-faq-heading"><h2 id="mh-faq-heading">Buying and visiting</h2>{faqs.map(faq => <details key={faq.question} id={faq.id} ref={faq.id === 'delivery' ? deliveryFaq : undefined}><summary>{faq.question}<ChevronDown size={20} aria-hidden="true" /></summary><div><p>{faq.answer}</p>{faq.id === 'delivery' && settings.deliveryPricing?.enabled && <DeliveryEstimator expanded customerEnquiries={publicEnquiriesEnabled} />}{faq.href.startsWith("#") ? <a href={abaza ? "#contact" : faq.href} className="mh-text-link">{faq.label}<ArrowRight size={16}/></a> : <Link href={abaza && faq.id === "delivery" ? "/delivery" : faq.href} className="mh-text-link">{faq.label}<ArrowRight size={16}/></Link>}</div></details>)}</section>
      {!abaza && sections.visit && <MultiHomeVisit settings={settings} />}
      {!abaza && <section id="contact" className="mh-section mh-contact" aria-labelledby="mh-contact-heading"><h2 id="mh-contact-heading">Contact us</h2><div className="mh-contact-grid">{phone && <a href={phone} onClick={() => recordContactIntent({ channel: 'call', source: 'homepage' })}><Phone size={20} aria-hidden="true" /><span>Call the showroom<strong>{formatPhoneDisplay(settings.contact.phone!)}</strong></span></a>}{settings.contact.email && <a href={`mailto:${settings.contact.email}`}><Mail size={20} aria-hidden="true" /><span>Email<strong>{settings.contact.email}</strong></span></a>}{whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => recordContactIntent({ channel: 'whatsapp', source: 'homepage' })}><SiWhatsapp size={20} aria-hidden="true" /><span>Message us<strong>WhatsApp</strong></span></a>}{!phone && !settings.contact.email && !whatsapp && <Link className="mh-button" href="/contact">Contact the dealership</Link>}</div></section>}
    </div>
    {whatsapp && <a className="mh-whatsapp-float" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp" onClick={() => recordContactIntent({ channel: 'whatsapp', source: 'homepage' })}>{abaza ? <AbazaSymbol name="whatsapp" /> : <SiWhatsapp size={27} />}</a>}
  </div>;
}

/** Compatibility export for existing imports of the approved layout. */
export const MultiChoiceHomepage = DealershipHomepage;
