import { AbazaFormBand } from '@/components/website-templates/abaza-form-band';
import { AbazaPageTitle } from '@/components/website-templates/abaza-assets';
import { EnquiryForm } from '@/components/enquiry-form';
import { useStock } from '@/lib/stock-context';
import { websiteText } from "@/lib/website-content";
import './customer-workflows.css';
import { useState } from 'react';
import { Link, useSearch } from 'wouter';
import { ArrowLeft, ArrowRight, Check, Copy, Mail, MapPin, MessageCircle, Phone } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useDealerSettings } from '@/lib/dealer-settings-context';
import { usePageMeta } from '@/hooks/use-page-meta';
import { getEnquiryHref, getPhoneHref, getWhatsAppHref } from '@/lib/cta-helpers';
import { formatPhoneDisplay } from '@/lib/utils';
import { dealershipLocation } from '@/lib/dealership-location';
import { appointmentVisitNote, customerOpeningHours } from '@/lib/dealership-customer-copy';
import { isMultiChoiceWebsite } from '@/lib/multi-home-scope';
import { selectedWebsiteTemplate } from '@/lib/website-template';
import { GraphiteContact } from '@/components/graphite/graphite-contact';
import { ApexContact } from './apex-contact';

function AbazaContactForm({vehicleId}:{vehicleId:string|null}){
  const {stock}=useStock();
  return <AbazaFormBand title="Send an enquiry"><EnquiryForm embedded vehicle={stock?.cars.find(car=>car.id===vehicleId)} presentation="contact"/></AbazaFormBand>;
}

export default function Contact() {
  const { settings, isLoading, isError, publicEnquiriesEnabled } = useDealerSettings();
  const vehicleId = new URLSearchParams(useSearch()).get('vehicleId');
  const vehicle = vehicleId ? { id: vehicleId } : undefined;
  const [copyStatus, setCopyStatus] = useState('');
  const location = dealershipLocation(settings.address);
  const phoneHref = getPhoneHref(settings);
  const whatsAppHref = getWhatsAppHref(`Hello ${settings.identity.name}, I’d like to ask about a car or arrange a visit.`, settings);
  const content = settings.presentation;
  const visitInstructions = content?.visitInstructions?.trim();
  const appointmentOnly = isMultiChoiceWebsite();
  const parkingInstructions = content?.parkingInstructions?.trim();
  const email = settings.contact.email?.trim();
  const emailAt = email?.lastIndexOf("@") ?? -1;
  const canBook = Boolean(settings.testDriveBooking?.enabled);
  const hours = customerOpeningHours(settings.hours);
  usePageMeta({
    title: `Contact us & directions | ${settings.identity.name}`,
    description: `Contact ${settings.identity.name}${settings.address?.city ? ` in ${settings.address.city}` : ''}. Find our contact details, opening hours and information for your visit.`,
  });
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(location.lines.join(', '));
      setCopyStatus('Address copied');
    } catch {
      setCopyStatus('Could not copy automatically. Select and copy the address shown above.');
    }
  };

  const template = selectedWebsiteTemplate(settings.presentation);
  // The postcode centre marks the showroom area. The directions link uses the full address.
  const hayesMap = settings.address?.postcode?.replace(/\s/g, '').toUpperCase() === 'UB33EP';
  if (template === 'abaza') return <div className="az-service"><AbazaPageTitle kind="contact" title="Contact us"/><div className="az-content az-contact-page">
    <h2>{settings.identity.name}</h2>{!location.isSample && location.directions && <>{hayesMap ? <figure className="az-location-map"><a href={location.directions} target="_blank" rel="noopener noreferrer"><img src="/brand/abaza/showroom-area.svg" alt="Map of the showroom postcode, UB3 3EP, in Hayes. Open directions to the full address." /></a><figcaption>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></figcaption></figure> : <iframe loading="lazy" title={settings.identity.name+' showroom map'} src={'https://www.google.com/maps?q='+encodeURIComponent(location.lines.join(', '))+'&output=embed'} referrerPolicy="no-referrer-when-downgrade"/>}<address>{location.lines.join(', ')} <a href={location.directions} target="_blank" rel="noopener noreferrer">Open directions</a></address></>}
    <div className="az-contact-columns"><section><h2>Get in touch</h2>{phoneHref && <a href={phoneHref}>{formatPhoneDisplay(settings.contact.phone||'')}</a>}{email && <a href={'mailto:'+email}>{email}</a>}{whatsAppHref && <a href={whatsAppHref}>WhatsApp</a>}{canBook && <Link href={getEnquiryHref('viewing',vehicle)}>Book a test drive</Link>}</section><section><h2>Opening hours</h2><dl>{settings.hours?.map(row=><div key={row.days}><dt>{row.days}</dt><dd>{row.times}</dd></div>)}</dl></section></div>
    </div>{publicEnquiriesEnabled && <AbazaContactForm vehicleId={vehicleId}/>}<div className="az-editorial"><section><h2>Directions</h2>{appointmentOnly && <p>{appointmentVisitNote}</p>}{visitInstructions && <p>{visitInstructions}</p>}{parkingInstructions && <p>{parkingInstructions}</p>}{location.directions && <a className="az-button" href={location.directions} target="_blank" rel="noopener noreferrer">Get directions</a>}</section></div></div>;
  if (template === 'autodeal' && appointmentOnly) return <ApexContact />;
  if (template === null) return <GraphiteContact vehicle={vehicle} />;
  return <div className="friendly-page friendly-contact luxxy-shell bg-background pb-14 sm:pb-20">
    <div className="container mx-auto px-4 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-xs font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to showroom</Link>
      <header className="friendly-banner mt-4 max-w-3xl pb-7 sm:pb-10">
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{websiteText(settings, "contactTitle")}</h1>
        <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground">{websiteText(settings, "contactIntroduction")}</p>
        {(publicEnquiriesEnabled || canBook) && (
          <div className="contact-primary-actions mt-5 flex flex-wrap gap-3">
            {publicEnquiriesEnabled && (
              <Button asChild className="min-h-12">
                <Link id="contact-message" href={getEnquiryHref('general', vehicle)}>Send an enquiry<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              </Button>
            )}
            {canBook && (
              <Button asChild variant={publicEnquiriesEnabled ? "outline" : "default"} className="min-h-12">
                <Link href={getEnquiryHref('viewing', vehicle)}>Book a test drive<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              </Button>
            )}
          </div>
        )}
      </header>

      {isLoading ? <div role="status" aria-busy="true" className="mb-8 border-y border-border py-8 text-sm text-muted-foreground">Loading contact and visiting details…</div> : isError ? <div role="alert" className="mb-8 flex flex-wrap items-center justify-between gap-4 border-y border-border py-5"><p className="max-w-xl text-sm leading-6">We couldn’t load our latest contact and visiting details. Please confirm the address and opening hours before travelling.</p><Button variant="outline" onClick={() => window.location.reload()}>Try again</Button></div> : null}

      <div className="contact-overview grid items-start gap-7 border-t border-border pt-7 lg:gap-x-12 lg:pt-10">
        <section aria-labelledby="find-us-heading" className="min-w-0" data-testid="contact-location">
          <div className="rounded-lg border border-border bg-card px-5 py-5 text-foreground sm:p-7">
            <h2 id="find-us-heading" tabIndex={-1} className="flex scroll-mt-28 items-center gap-2 font-display text-2xl font-semibold outline-none"><MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />{websiteText(settings, "contactDirectionsHeading")}</h2>
            {!isLoading && !isError && <>
              <address className="mt-2 max-w-sm not-italic text-base leading-7 text-muted-foreground" data-testid="contact-address">{!location.isSample && location.lines.length ? location.lines.join(', ') : 'Contact us for our showroom address.'}</address>
              {appointmentOnly && <p className="mt-2 text-sm leading-6 text-muted-foreground">{appointmentVisitNote}</p>}
              {location.directions ? <div className="mt-2 flex flex-wrap items-center gap-x-5">
                <a href={location.directions} target="_blank" rel="noopener noreferrer" data-testid="contact-directions" className="text-link inline-flex min-h-11 items-center gap-2 text-sm">Get directions<ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
                <button type="button" onClick={copyAddress} className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4">{copyStatus === 'Address copied' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}Copy address</button>
              </div> : !location.isSample && <p className="mt-4 text-xs leading-5 text-muted-foreground">Please contact us for directions before setting off.</p>}
              {copyStatus && <p role="status" className="mt-3 text-xs leading-5">{copyStatus}</p>}
            </>}
            {(isLoading || isError) && <p className="mt-5 text-sm leading-6 text-muted-foreground">{isLoading ? 'Loading showroom location…' : 'Contact us to confirm our location.'}</p>}
          </div>

        </section>

        <section aria-labelledby="talk-heading" className="contact-talk-panel min-w-0">
          <h2 id="talk-heading" className="font-display text-2xl font-semibold tracking-tight">{websiteText(settings, "contactTalkHeading")}</h2>
          <div className="mt-5 divide-y divide-border border-y border-border">
            {phoneHref && <a href={phoneHref} className="group flex min-h-24 items-center gap-4 py-5" data-testid="contact-phone"><Phone className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">Call</span><span className="contact-phone-number mt-1 block font-display text-xl font-semibold group-hover:text-accent">{formatPhoneDisplay(settings.contact.phone!)}</span></span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>}
            {whatsAppHref && <a href={whatsAppHref} target="_blank" rel="noopener noreferrer" className="group flex min-h-24 items-center gap-4 py-5" data-testid="contact-whatsapp"><MessageCircle className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="mt-1 block font-display text-lg font-semibold group-hover:text-accent">WhatsApp</span></span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>}
            {email && (
              <a href={`mailto:${email}`} className="group flex min-h-24 items-center gap-4 py-5" data-testid="contact-email">
                <Mail className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted-foreground">Email us</span>
                  <span className="contact-email-address mt-1 block [overflow-wrap:anywhere] font-semibold group-hover:text-accent">
                    {emailAt > 0 ? <>{email.slice(0, emailAt)}<wbr />{email.slice(emailAt)}</> : email}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>
        {!isLoading && !isError && <section className="contact-hours" aria-labelledby="contact-hours-heading">
          <h2 id="contact-hours-heading" className="text-base font-semibold">Opening hours</h2>{hours.length ? <dl className="mt-3 divide-y divide-border">{hours.map((hour, index) => <div key={index} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm"><dt className="text-muted-foreground">{hour.days}</dt><dd className="font-medium">{hour.times}</dd></div>)}</dl> : <p className="mt-3 text-sm leading-6 text-muted-foreground">Contact us to confirm a suitable time.</p>}<p className="mt-3 text-xs leading-5 text-muted-foreground">Please confirm your test drive before travelling, including visits on bank holidays.</p>
        </section>}
      </div>

      {!isLoading && !isError && (visitInstructions || parkingInstructions) && <section className={`mt-10 grid gap-7 border-y border-border py-7 lg:gap-16${visitInstructions && parkingInstructions ? ' sm:grid-cols-2' : ''}`} aria-label="Before your visit">
        {visitInstructions && <div><h2 className="font-display text-xl font-semibold">{websiteText(settings, "contactBeforeHeading")}</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">{visitInstructions}</p></div>}
        {parkingInstructions && <div><h2 className="font-display text-xl font-semibold">{websiteText(settings, "contactParkingHeading")}</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">{parkingInstructions}</p></div>}
      </section>}
    </div>
  </div>;
}
