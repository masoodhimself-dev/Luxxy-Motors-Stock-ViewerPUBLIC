import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { vehicleDetailPath } from '@workspace/vehicle-meta';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { VehicleWhatsApp } from '@/components/vehicle-whatsapp';
import { recordBookingIntent } from '@/lib/cta-helpers';
import { formatPhoneDisplay, vehicleDisplayTitle } from '@/lib/utils';
import type { Car } from '@/lib/stock-context';
import { prestigeMakeBadge, prestigeSpecIcon } from './prestige';
import { PrestigeFuelEstimate } from './prestige-fuel-estimate';
import './prestige-vehicle.css';

const BookingForm = lazy(() => import('@/components/test-drive-booking').then(module => ({ default: module.TestDriveBooking })));
const ExchangeForm = lazy(() => import('@/components/part-exchange-form').then(module => ({ default: module.PartExchangeForm })));

type Fact = { label: string; value: string; testId?: string };
type Props = {
  car: Car;
  stock: Car[];
  title: string;
  trim?: string;
  facts: Fact[];
  features: string[];
  breadcrumbs: ReactNode;
  price: ReactNode;
  tools: ReactNode;
  gallery: ReactNode;
  description: ReactNode;
  specification: ReactNode;
  records: ReactNode;
  enquiry?: ReactNode;
  onEnquire: () => void;
  allowBooking: boolean;
  allowExchange: boolean;
  readOnly: boolean;
  reservation: ReactNode;
  similar: Car[];
  phone?: string | null;
  phoneHref?: string | null;
};

export function PrestigeVehicleAdvert(props: Props) {
  const { car, title, facts, features, stock } = props;
  const [dialog, setDialog] = useState<'booking' | 'exchange' | null>(null);
  const badge = prestigeMakeBadge(car.make);
  const isBooking = dialog === 'booking';
  const heading = [car.year, title].filter(Boolean).join(' ');
  const stockFilters: Record<string, Record<string, string>> = {
    Make: { make: car.make || '' }, Model: { make: car.make || '', model: car.model || '' },
    Body: { bodyType: car.bodyType || '' }, Fuel: { fuel: car.fuel || '' },
    Transmission: { transmission: car.transmission || '' },
  };
  const leadFacts: Fact[] = [
    ...(car.make ? [{ label: 'Make', value: car.make }] : []),
    ...(car.model ? [{ label: 'Model', value: car.model }] : []),
    ...facts,
  ];
  return <article className="pre-advert pre-vehicle" data-template-composition="prestige-autohaus">
    {props.breadcrumbs}
    <div className="pre-advert-wrap">
      <div className="pre-advert-heading pre-vehicle-overview" data-testid="vehicle-identity">
        {badge && <div className="pre-advert-badge"><img className="pre-make-badge" data-local-mark={badge.startsWith('/brand/car-makes/') || undefined} src={badge} width={100} height={100} alt="" /></div>}
        <div className="pre-advert-identity">
          <h1>{heading}</h1>
          {props.trim && <p>{props.trim}</p>}
          <dl className="pre-advert-facts vehicle-key-facts" aria-label="Vehicle details">
            {leadFacts.map(fact => {
              const icon = prestigeSpecIcon(fact.label);
              const filter = stockFilters[fact.label];
              return <div key={fact.label}><dt>{icon && <img src={icon} width={14} height={14} alt="" />}<span className="sr-only">{fact.label}</span></dt>
                <dd data-testid={fact.testId}>{filter ? <Link href={'/stock?' + new URLSearchParams(filter)}>{fact.value}</Link> : fact.value}{['Seats','Doors'].includes(fact.label) ? ' ' + fact.label.toLowerCase() : ''}</dd>
              </div>;
            })}
          </dl>
        </div>
        <div className="pre-advert-price">{props.price}</div>
      </div>
      <div className="pre-advert-tool-line"><div className="pre-vehicle-tools pre-advert-tools" role="group" aria-label="Vehicle tools">{props.tools}</div></div>
    </div>
    <section className="pre-advert-media" aria-label="Vehicle photographs and enquiries">
      <div className="pre-advert-wrap">
        {props.gallery}
        <div className="pre-advert-ctas pre-vehicle-purchase" data-testid="desktop-purchase-panel">
          {props.enquiry && <a href="#vehicle-enquiry" className="pre-advert-cta pre-advert-cta-primary" onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
            event.preventDefault(); props.onEnquire();
          }}>Vehicle Enquiry</a>}
          {props.allowExchange && <button type="button" className="pre-advert-cta" aria-haspopup="dialog" onClick={() => setDialog('exchange')}><span className="pre-glyph" aria-hidden="true">&#xf021;</span>Part Exchange</button>}
          {props.allowBooking && <button type="button" className="pre-advert-cta" data-vehicle-contact="booking" aria-haspopup="dialog" onClick={() => {
            recordBookingIntent({ source: 'car_detail', vehicleContext: true }); setDialog('booking');
          }}><span className="pre-glyph" aria-hidden="true">&#xf084;</span>Book a Test Drive</button>}
        </div>
        {props.reservation}
      </div>
    </section>
    <div className="pre-advert-wrap">
      <div className="pre-advert-information" id="vehicle-overview-section">
        <div className="pre-advert-copy">{props.description}</div>
        <div className="pre-advert-accordions pre-information-panels">
          {features.length > 0 && <details className="vehicle-equipment-chapter" open><summary>Features</summary>
            <div><h3 id="features-heading">{title} features</h3><ul className="pre-advert-feature-list">{features.map(feature => <li key={feature}>{feature}</li>)}</ul></div>
          </details>}
          {props.specification && <details className="vehicle-technical-disclosure" open={!features.length}><summary>Technical Specification</summary>{props.specification}</details>}
          <details><summary>History and showroom information</summary><div>{props.records}</div></details>
          {props.similar.length > 0 && <details><summary>Similar vehicles</summary><ul>{props.similar.map(other => <li key={other.id}><Link href={vehicleDetailPath(other)}>{vehicleDisplayTitle(other)}</Link></li>)}</ul></details>}
        </div>
      </div>
      <PrestigeFuelEstimate key={car.id} car={car} />
    </div>
    <div className="pre-advert-contact"><div className="pre-advert-wrap">
      {props.enquiry && <section className="pre-advert-form" id="vehicle-enquiry" aria-labelledby="vehicle-enquiry-heading">
        <h2 id="vehicle-enquiry-heading" tabIndex={-1}>Vehicle Enquiry Form</h2>
        {props.enquiry}
      </section>}
      <div className="pre-advert-contact-methods">
        {props.phoneHref && <p className="pre-advert-call">Or call us on <a href={props.phoneHref}><span className="pre-glyph" aria-hidden="true">&#xf095;</span> {formatPhoneDisplay(props.phone || '')}</a></p>}
        <div className="pre-advert-chat"><VehicleWhatsApp car={car} compact /></div>
      </div>
    </div></div>
    <Dialog open={dialog !== null} onOpenChange={open => { if (!open) setDialog(null); }}>
      {dialog && <DialogContent className="pre-advert-dialog" data-prestige-vehicle-dialog={dialog}>
        <DialogTitle>{isBooking ? 'Book a Test Drive' : 'Part Exchange'}</DialogTitle>
        <DialogDescription>{heading}{props.trim ? ' · ' + props.trim : ''}</DialogDescription>
        <Suspense fallback={<p role="status">Loading form…</p>}>{isBooking
          ? <BookingForm vehicle={car} stockCars={stock} embedded />
          : <ExchangeForm vehicle={car} stockCars={stock} readOnly={props.readOnly} />}</Suspense>
      </DialogContent>}
    </Dialog>
  </article>;
}
