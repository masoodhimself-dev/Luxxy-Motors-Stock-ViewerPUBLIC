import { AbazaSymbol } from '@/components/website-templates/abaza-assets';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ChevronDown } from 'lucide-react';
import { vehicleDetailPath } from '@workspace/vehicle-meta';
import type { Car } from '@/lib/stock-context';
import { getThumbnailUrl, vehicleDisplayTitle } from '@/lib/utils';

type Props = {
  dealer: string;
  photo?: string;
  cars: Car[];
  search: ReactNode;
};

export function AbazaHomeIntro({ dealer, photo, cars, search }: Props) {
  const [slide, setSlide] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const formId = useId();
  const covers = [
    ...(photo ? [{ src: photo, label: dealer, href: '/stock' }] : []),
    ...cars.map(car => ({ src: getThumbnailUrl(car), label: vehicleDisplayTitle(car), href: vehicleDetailPath(car) })),
  ].filter((item, i, all) => item.src && !failed.includes(item.src) && all.findIndex(other => other.src === item.src) === i).slice(0, 5);
  const index = covers.length ? slide % covers.length : 0;
  const cover = covers[index];
  return <>
    {cover && <section className="abaza-cover" aria-label="Showroom photographs">
      <Link href={cover.href} className="abaza-cover-link" aria-label={cover.href === '/stock' ? 'Browse our cars' : `View ${cover.label}`}>
        <img src={cover.src} alt={cover.label} fetchPriority="high" onError={() => setFailed(previous => [...previous, cover.src])} />
      </Link>
      {covers.length > 1 && <div className="abaza-cover-controls">
        <button type="button" aria-label="Previous photograph" onClick={() => setSlide((index + covers.length - 1) % covers.length)}><AbazaSymbol name="previous" /></button>
        <span aria-live="polite">{index + 1} / {covers.length}</span>
        <button type="button" aria-label="Next photograph" onClick={() => setSlide((index + 1) % covers.length)}><AbazaSymbol name="next" /></button>
      </div>}
    </section>}
    <section className="abaza-finder"><div className="mh-container">
      <h1 id="home-heading" tabIndex={-1}>
        <span className="abaza-finder-title">Search our stock</span>
        <button type="button" aria-expanded={expanded} aria-controls={formId} onClick={() => setExpanded(!expanded)}>Search our stock <ChevronDown aria-hidden="true" /></button>
      </h1>
      <div id={formId} className="abaza-search-panel" data-expanded={expanded}>{search}</div>
    </div></section>
  </>;
}
