import { lazy, Suspense, useEffect, useRef, useState, type Ref } from "react";
import { Link, useLocation } from "wouter";
import { Star, Menu, Facebook, ChevronDown } from "lucide-react";
import { AbazaSymbol } from "./abaza-assets";
import type { MultiHomeSettings } from "../multi-home-header";
import { readStockSelection, useShortlistShare } from "../car-comparison-tray";
import { currentComparisonIds } from "@/lib/car-comparison";
import { useStock } from "@/lib/stock-context";
import { getPhoneHref, getWhatsAppHref } from "@/lib/cta-helpers";
import { multiChoiceHomeSections } from "@/lib/multi-choice-home-sections";
import { dealershipLocation } from "@/lib/dealership-location";
import { homeSectionHref } from "@/lib/private-website-preview";
import { DealerWordmark } from "../brand/wordmark";
import { PrivacyNoticeLink } from "../privacy-notice-link";
import { formatPhoneDisplay } from "@/lib/utils";

const Compare = lazy(() =>
  import("../car-comparison").then((module) => ({
    default: module.CarComparison,
  })),
);

function Social({ settings }: { settings: MultiHomeSettings }) {
  const whatsapp = getWhatsAppHref(undefined, settings);
  const facebook = settings.social.facebook;
  return (
    <div className="az-social">
      {whatsapp && (
        <a href={whatsapp} aria-label="WhatsApp">
          <AbazaSymbol name="whatsapp" />
        </a>
      )}
      {facebook && /^https:\/\/(www\.)?facebook\.com\//i.test(facebook) && (
        <a href={facebook} aria-label="Facebook">
          <Facebook size={22} />
        </a>
      )}
    </div>
  );
}

export function AbazaHeader({
  settings,
  headerRef,
  logo,
  book,
  enquiries,
  saved,
}: {
  settings: MultiHomeSettings;
  headerRef: Ref<HTMLElement>;
  logo?: string | null;
  book: string;
  enquiries: boolean;
  saved: number;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState("");
  const [path] = useLocation();
  const trigger = useRef<HTMLButtonElement>(null);
  const stockToggle = useRef<HTMLButtonElement>(null);
  const reviewsToggle = useRef<HTMLButtonElement>(null);
  const sections = multiChoiceHomeSections(settings);
  const { stock } = useStock();
  const makes = [
    ...new Set((stock?.cars ?? []).map((car) => car.make).filter(Boolean)),
  ].sort();
  const phone = getPhoneHref(settings);
  const [ids, setIds] = useState(readStockSelection),
    [compareOpen, setCompareOpen] = useState(false);
  const share = useShortlistShare(),
    cars = stock?.cars ?? [];
  const selected = currentComparisonIds(ids, cars).map((id) =>
    cars.find((car) => car.id === id)!,
  );
  useEffect(() => {
    const update = () => setIds(readStockSelection());
    window.addEventListener("stock-comparison-changed", update);
    return () => window.removeEventListener("stock-comparison-changed", update);
  }, []);
  const compareLabel = (
    <>
      <Star size={18} fill="currentColor" /> ({selected.length}) Compare
      vehicles
    </>
  );
  const close = () => {
    setOpen(false);
    setGroup("");
  };
  useEffect(close, [path]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);
  const toggleGroup = (key: string) => setGroup(group === key ? "" : key);
  const stockGroup = (
    <div className="az-nav-group">
      <Link href="/stock" onClick={close}>
        Quality used cars
      </Link>
      <button
        type="button"
        ref={stockToggle}
        aria-label="Browse by make"
        aria-expanded={group === "stock"}
        aria-controls="az-stock-menu"
        onClick={() => toggleGroup("stock")}
      >
        <ChevronDown />
      </button>
      {group === "stock" && (
        <div className="az-subnav" id="az-stock-menu">
          <Link href="/stock" onClick={close}>
            All used cars
          </Link>
          {makes.map((make) => (
            <Link
              key={make}
              href={"/stock?make=" + encodeURIComponent(make!)}
              onClick={close}
            >
              {make}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <header
      ref={headerRef}
      data-site-header
      className="az-mast"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (group) {
          setGroup("");
          (group === "stock" ? stockToggle : reviewsToggle).current?.focus();
        } else if (open) {
          close();
          trigger.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (
          e.relatedTarget instanceof Node &&
          !e.currentTarget.contains(e.relatedTarget)
        )
          close();
      }}
    >
      <div className="az-mast-top">
        <div className="az-shortlist">
          {" "}
          {selected.length >= 2 ? (
            <button
              type="button"
              onClick={() => {
                share.reset();
                setCompareOpen(true);
              }}
            >
              {compareLabel}
            </button>
          ) : (
            <Link
              href="/stock"
              title="Select cars from the stock list to compare"
            >
              {compareLabel}
            </Link>
          )}
          <Social settings={settings} />
        </div>
        <Link
          href="/"
          className="az-wordmark"
          aria-label={settings.identity.name + " home"}
          onClick={close}
        >
          {logo ? (
            <img src={logo} alt={settings.identity.name} />
          ) : (
            <DealerWordmark {...settings.identity} />
          )}
        </Link>
        <div className="az-contacts">
          {enquiries && (
            <Link href="/enquire" aria-label="Message the showroom">
              <AbazaSymbol name="mail" />
            </Link>
          )}
          {phone && (
            <a
              href={phone}
              aria-label={
                "Call " + formatPhoneDisplay(settings.contact.phone || "")
              }
            >
              <AbazaSymbol name="phone" /> <span>Get in touch</span>
            </a>
          )}
        </div>
      </div>
      <div className="az-nav-bar">
        <button
          className="az-menu-trigger"
          type="button"
          ref={trigger}
          aria-label="Navigation menu"
          aria-expanded={open}
          aria-controls="az-nav"
          onClick={() => {
            setOpen(!open);
            setGroup("");
          }}
        >
          <Menu />
        </button>
        <nav
          id="az-nav"
          className="az-nav"
          aria-label="Primary navigation"
          data-open={open}
        >
          {stockGroup}
          {sections.partExchange && enquiries && (
            <Link href="/enquire?type=part_exchange" onClick={close}>
              Part exchange
            </Link>
          )}
          {sections.warranty && (
            <Link href="/warranty" onClick={close}>
              Warranty
            </Link>
          )}
          {sections.delivery && (
            <Link href="/delivery" onClick={close}>
              Delivery
            </Link>
          )}
          {settings.testDriveBooking?.enabled && (
            <Link href={book} onClick={close}>
              Book a test drive
            </Link>
          )}
          {sections.reviews && (
            <div className="az-nav-group">
              <a
                href={homeSectionHref("reviews", path === "/")}
                onClick={close}
              >
                Our reviews
              </a>
              <button
                type="button"
                ref={reviewsToggle}
                aria-label="Review links"
                aria-expanded={group === "reviews"}
                onClick={() => toggleGroup("reviews")}
              >
                <ChevronDown />
              </button>
              {group === "reviews" && (
                <div className="az-subnav">
                  <a
                    href={homeSectionHref("reviews", path === "/")}
                    onClick={close}
                  >
                    Customer reviews
                  </a>
                </div>
              )}
            </div>
          )}
          <Link href="/contact" onClick={close}>
            Contact us
          </Link>
          <Link className="az-nav-saved" href="/saved" onClick={close}>
            Saved vehicles ({saved})
          </Link>
        </nav>
      </div>
      {compareOpen && (
        <Suspense fallback={null}>
          <Compare
            cars={selected}
            open={compareOpen}
            onOpenChange={setCompareOpen}
            onShare={(ids) => void share.share(ids)}
            shareStatus={share.shareStatus}
            copyLink={share.copyLink}
            returnSource="stock"
          />
        </Suspense>
      )}
    </header>
  );
}

export function AbazaFooter({ settings }: { settings: MultiHomeSettings }) {
  const location = dealershipLocation(settings.address),
    sections = multiChoiceHomeSections(settings),
    phone = getPhoneHref(settings);
  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    timeZone: "Europe/London",
  }).format(new Date());
  return (
    <footer className="az-footer" id="contact">
      <div className="az-footer-inner">
        <section>
          <h2>Contact us</h2>
          <Link className="az-button" href="/contact">
            Get in touch
          </Link>
          <p>{settings.identity.name}</p>
          {!location.isSample && <address>{location.lines.join(", ")}</address>}
          {phone && (
            <a href={phone}>
              {formatPhoneDisplay(settings.contact.phone || "")}
            </a>
          )}
        </section>
        <section>
          <h2>Sales</h2>
          <dl>
            {settings.hours?.map((row) => (
              <div key={row.days} data-today={row.days === today}>
                <dt>{row.days}</dt>
                <dd>{row.times}</dd>
              </div>
            ))}
          </dl>
        </section>
        <nav aria-label="Useful links">
          <h2>Useful links</h2>
          <Link href="/stock">Used cars</Link>
          {sections.warranty && <Link href="/warranty">Warranty</Link>}
          {sections.delivery && <Link href="/delivery">Delivery</Link>}
          <PrivacyNoticeLink url={settings.legal.privacyUrl} className="" />
          {settings.legal.termsUrl && (
            <a href={settings.legal.termsUrl}>Terms &amp; conditions</a>
          )}
          {settings.legal.cookieUrl && (
            <a href={settings.legal.cookieUrl}>Cookies</a>
          )}
        </nav>
        <section>
          <h2>Follow us</h2>
          <Social settings={settings} />
        </section>
      </div>
      <p className="az-copyright">
        © {new Date().getFullYear()}{" "}
        {settings.legal.companyName || settings.identity.name}
        {settings.legal.companyNumber &&
          " · Company no. " + settings.legal.companyNumber}
        {settings.legal.vatNumber && " · VAT no. " + settings.legal.vatNumber}
      </p>
    </footer>
  );
}
