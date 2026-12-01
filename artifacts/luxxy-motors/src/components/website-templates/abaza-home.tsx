import { useId, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ChevronDown } from 'lucide-react';
import { vehicleDetailPath } from '@workspace/vehicle-meta';
import type { Car } from '@/lib/stock-context';
import { getThumbnailUrl, getSafeImageUrl, vehicleDisplayTitle } from '@/lib/utils';

type Props = {
  dealer: string;
  photo?: string;
  cars: Car[];
  search: ReactNode;
};

export function AbazaHomeIntro({ dealer, photo, cars, search }: Props) {

  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const formId = useId();
  // This published side profile fits the original wide crop. It disappears when the listing sells.
  const profileCar = cars.find(car=>car.images?.some(image=>getSafeImageUrl(image).includes('/AETV62598954_7.jpg')));
  const profile = profileCar?.images.find(image=>getSafeImageUrl(image).includes('/AETV62598954_7.jpg'));
  const covers = [
    ...(photo ? [{ src: photo, label: dealer, href: '/stock' }] : []),
    ...(profileCar && profile ? [{src:getSafeImageUrl(profile),label:vehicleDisplayTitle(profileCar),href:vehicleDetailPath(profileCar)}] : []),
    ...cars.map(car => ({ src: getThumbnailUrl(car), label: vehicleDisplayTitle(car), href: vehicleDetailPath(car) })),
  ].filter((item, i, all) => item.src && !failed.includes(item.src) && all.findIndex(other => other.src === item.src) === i).slice(0, 5);
  const cover = covers[0];
  return <>
    {cover && <section className="abaza-cover" aria-label="Showroom photographs">
      <Link href={cover.href} className="abaza-cover-link" aria-label={cover.href === '/stock' ? 'Browse our cars' : `View ${cover.label}`}>
        <img src={cover.src} alt={cover.label} fetchPriority="high" onError={() => setFailed(previous => [...previous, cover.src])} />
      </Link>
    </section>}
    <section className="abaza-finder"><div className="mh-container">
      <h1 id="home-heading" tabIndex={-1}>
        <span className="abaza-finder-title">Search</span>
        <button type="button" aria-expanded={expanded} aria-controls={formId} onClick={() => setExpanded(!expanded)}>Search <ChevronDown aria-hidden="true" /></button>
      </h1>
      <div id={formId} className="abaza-search-panel" data-expanded={expanded}>{search}</div>
    </div></section>
  </>;
}
