import { isMultiChoiceWebsite } from "@/lib/multi-home-scope";
import { abazaDerivative } from "./abaza-assets";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { vehicleDetailPath } from "@workspace/vehicle-meta";
import type { Car } from "@/lib/stock-context";
import type { DealerConfig } from "@/config/dealer";
import { formatPrice, getThumbnailUrl, vehicleDisplayTitle } from "@/lib/utils";
import { abazaMakeLogo, AbazaSymbol } from "./abaza-assets";
import {
  multiChoiceHomeSections,
  multiChoiceReviews,
  multiChoiceReviewsUrl,
} from "@/lib/multi-choice-home-sections";
import { warrantySummary } from "@/lib/dealership-customer-copy";
import { deliveryPriceQualification } from "@/lib/delivery-estimate";
import { stockVariant } from "@/lib/stock-presentation";
import { stockBudgetOptions } from "@/lib/stock-budget-options";
import type { FilterState } from "../filters";

const photos = "/brand/abaza/photos/";
const titleFor = (car: Car) =>
  [vehicleDisplayTitle(car), abazaDerivative(stockVariant(car), car.engineSize)].filter(Boolean).join(" ");

function Ribbon({
  label,
  kind,
  items,
}: {
  label: string;
  kind: "makes" | "cars";
  items: ReactNode[];
}) {
  const ref = useRef<HTMLUListElement>(null),
    id = useId();
  const [limits, setLimits] = useState({ before: false, after: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const vertical = getComputedStyle(el).flexDirection === "column";
      const start = vertical ? el.scrollTop : el.scrollLeft,
        max = vertical
          ? el.scrollHeight - el.clientHeight
          : el.scrollWidth - el.clientWidth;
      setLimits({ before: start > 2, after: start < max - 2 });
    };
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    observer?.observe(el);
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer?.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [items.length]);
  function move(dir: number) {
    const el = ref.current,
      first = el?.firstElementChild;
    if (!el || !first) return;
    const vertical = getComputedStyle(el).flexDirection === "column",
      bounds = first.getBoundingClientRect();
    el.scrollBy({
      left: vertical ? 0 : dir * (bounds.width + 12),
      top: vertical ? dir * (bounds.height + 12) : 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <div className={"az-ribbon az-ribbon-" + kind}>
      <ul ref={ref} id={id} aria-label={label} tabIndex={0}>
        {items}
      </ul>
      {(limits.before || limits.after) && (
        <div className="az-ribbon-arrows">
          <button
            aria-label={"Previous " + label}
            aria-controls={id}
            disabled={!limits.before}
            onClick={() => move(-1)}
          >
            <AbazaSymbol name="previous" />
          </button>
          <button
            aria-label={"Next " + label}
            aria-controls={id}
            disabled={!limits.after}
            onClick={() => move(1)}
          >
            <AbazaSymbol name="next" />
          </button>
        </div>
      )}
    </div>
  );
}

export function AbazaCarRibbon({
  cars,
  heading,
}: {
  cars: Car[];
  heading: string;
}) {
  if (!cars.length) return null;
  return (
    <section className="az-featured">
      <h2 className="az-heading">{heading}</h2>
      <Ribbon
        label={heading.toLowerCase()}
        kind="cars"
        items={cars.map((car) => (
          <li key={car.id}>
            <Link href={vehicleDetailPath(car)}>
              <div className="az-feature-photo">
                {getThumbnailUrl(car) ? (
                  <img
                    src={getThumbnailUrl(car)}
                    alt={vehicleDisplayTitle(car)}
                    loading="lazy"
                  />
                ) : (
                  <span>Photographs available on request</span>
                )}
                <strong>
                  {car.price
                    ? formatPrice(car.price, car.currency)
                    : "Price on request"}
                  {deliveryPriceQualification(car.priceType) && (
                    <small>{deliveryPriceQualification(car.priceType)}</small>
                  )}
                </strong>
              </div>
              <h3>
                {titleFor(car)}
                {car.inventoryStatus === "reserved" && " · Reserved"}
              </h3>
            </Link>
          </li>
        ))}
      />
    </section>
  );
}

export function AbazaFront({
  settings,
  cars,
  featured,
  filters,
  onSearch,
  loading,
  error,
  enquiries,
  photo,
  canBook,
}: {
  settings: DealerConfig;
  cars: Car[];
  featured: Car[];
  filters: FilterState;
  onSearch: (next: FilterState) => void;
  loading: boolean;
  error: string | null;
  enquiries: boolean;
  photo?: string | null;
  canBook: boolean;
}) {
  const [searchOpen, setSearchOpen] = useState(false),
    [makesOpen, setMakesOpen] = useState(false);
  const [make, setMake] = useState(filters.make),
    [model, setModel] = useState(filters.model),
    [low, setLow] = useState(filters.minPrice || ""),
    [high, setHigh] = useState(filters.maxPrice || "");
  const makes = [
      ...new Set(cars.flatMap((car) => (car.make ? [car.make] : []))),
    ].sort(),
    models = [
      ...new Set(
        cars.flatMap((car) =>
          car.make === make && car.model ? [car.model] : [],
        ),
      ),
    ].sort();
  const sections = multiChoiceHomeSections(settings),
    reviews = multiChoiceReviews(settings),
    reviewUrl = multiChoiceReviewsUrl(settings),
    city = settings.address?.city,
    dealer = settings.identity.name;
  const tiles = [
    {
      label: "Quality used cars",
      action: "View stock",
      image: "quality-stock",
      href: "/stock",
    },
    ...(sections.partExchange && enquiries
      ? [
          {
            label: "Part exchange",
            action: "Value my car",
            image: "interior",
            href: "/enquire?type=part_exchange",
          },
        ]
      : []),
    ...(sections.warranty
      ? [
          {
            label: "Warranty",
            action: "Explore cover",
            image: "seats",
            href: "/warranty",
          },
        ]
      : []),
    ...(canBook
      ? [
          {
            label: "Test drives",
            action: "Book a visit",
            image: "viewing",
            href: "/enquire?type=viewing",
          },
        ]
      : []),
    {
      label: "Contact us",
      action: "Get in touch",
      image: "contact-tile",
      href: "/contact",
    },
  ];
  const rangeError = Boolean(low && high && Number(low) > Number(high));
  const select = (
    label: string,
    value: string,
    change: (s: string) => void,
    options: string[],
    format = (s: string) => s,
    disabled = false,
  ) => (
    <label>
      <span>{label}</span>
      <select
        value={value}
        aria-label={label}
        onChange={(e) => change(e.target.value)}
        disabled={disabled}
      >
        <option value="">
          {label === "Minimum price"
            ? "Min"
            : label === "Maximum price"
              ? "Max"
              : label}
        </option>
        {(value && !options.includes(value)
          ? [value, ...options]
          : options
        ).map((v) => (
          <option key={v} value={v}>
            {format(v)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="az-front" data-abaza-page="home">
      <div className="abaza-cover">
        <Link
          href="/stock"
          className="abaza-cover-link"
          aria-label="Browse our cars"
        >
          <img
            src={photo || (isMultiChoiceWebsite() ? "/brand/multi-choice-motors/abaza-hero.webp" : photos + "hero.webp")}
            alt={dealer}
            width="1920"
            height="825"
            fetchPriority="high"
          />
        </Link>
      </div>
      <section className="az-search abaza-finder">
        <h2 className="az-heading">
          <span>Search</span>
          <button
            aria-expanded={searchOpen}
            aria-controls="az-home-filters"
            onClick={() => setSearchOpen(!searchOpen)}
          >
            Search <i aria-hidden="true">{searchOpen ? "⌃" : "⌄"}</i>
          </button>
        </h2>
        <form
          id="az-home-filters"
          className="az-front-search"
          data-expanded={searchOpen}
          aria-label="Search used cars"
          onSubmit={(e) => {
            e.preventDefault();
            if (!rangeError)
              onSearch({
                ...filters,
                make,
                model,
                minPrice: low,
                maxPrice: high,
                bodyType: "",
                fuel: "",
                transmission: "",
                year: "",
                search: "",
                sort: "",
                ulez: false,
              });
          }}
        >
          {select(
            "Make",
            make,
            (v) => {
              setMake(v);
              setModel("");
            },
            makes,
            undefined,
            loading,
          )}
          {select(
            "Model",
            model,
            setModel,
            models,
            undefined,
            !make || loading,
          )}
          {select(
            "Minimum price",
            low,
            setLow,
            stockBudgetOptions(cars, low).map(String),
            (v) => formatPrice(Number(v)),
          )}
          {select(
            "Maximum price",
            high,
            setHigh,
            stockBudgetOptions(cars, high).map(String),
            (v) => formatPrice(Number(v)),
          )}
          {rangeError && (
            <p role="alert">
              The minimum price must be below the maximum price.
            </p>
          )}
          <button
            className="az-primary"
            type="submit"
            disabled={rangeError || loading}
          >
            Search
          </button>
        </form>
      </section>
      <section className="az-front-welcome" id="about">
        <div
          className="az-welcome-shot"
          role="img"
          aria-label="Automotive artwork"
        />
        <div className="az-front-copy">
          <h1 className="az-heading" id="home-heading">
            Welcome to {dealer}
          </h1>
          <p>
            Explore our{" "}
            <Link href="/stock">used cars{city ? " in " + city : ""}</Link>.
            Each listing includes photographs, mileage, specifications and the
            advertised price.
          </p>
          <p>
            Choose a car to see its equipment and available history. If you have
            a question about a particular vehicle, our team can help before you
            travel.
          </p>
          {sections.warranty && (
            <p>
              <strong>Warranty</strong>
              <br />
              {warrantySummary(settings)}{" "}
              <Link href="/warranty">View warranty information</Link>.
            </p>
          )}
          {canBook && (
            <p>
              <strong>Visit the showroom</strong>
              <br />
              Choose a car and request a test drive. We’ll confirm your
              appointment before you travel.
            </p>
          )}
        </div>
      </section>
      {sections.reviews && (
        <section className="az-front-reviews" id="reviews">
          <h2 className="az-heading">Customer reviews</h2>
          {reviews.map((r, i) => (
            <blockquote key={i}>
              <p>{r.review}</p>
              <cite>
                {r.name} · {r.rating}/5
              </cite>
            </blockquote>
          ))}
          {reviewUrl && <a href={reviewUrl}>Read our reviews</a>}
        </section>
      )}
      <section className="az-front-promo">
        <div>
          <h2>Find your next car</h2>
          <p>
            Browse the latest arrivals at {dealer}, or get in touch to arrange a
            closer look.
          </p>
          <Link href="/contact" className="az-primary">
            Get in touch
          </Link>
        </div>
        <img src={photos + "about.webp"} alt="" loading="lazy" />
      </section>
      {makes.length > 0 && (
        <section className="az-manufacturers">
          <h2 className="az-heading">
            <span>Search manufacturers</span>
            <button
              aria-controls="az-make-list"
              aria-expanded={makesOpen}
              onClick={() => setMakesOpen(!makesOpen)}
            >
              Search manufacturers <i aria-hidden="true">⌄</i>
            </button>
          </h2>
          <div id="az-make-list" data-expanded={makesOpen}>
            <Ribbon
              kind="makes"
              label="manufacturers"
              items={makes.map((m) => (
                <li key={m}>
                  <Link href={"/stock?make=" + encodeURIComponent(m)}>
                    <img src={abazaMakeLogo(m, true)} alt="" />
                    <span>{m}</span>
                  </Link>
                </li>
              ))}
            />
          </div>
        </section>
      )}
      <nav
        className="az-front-tiles abaza-services"
        aria-label="Showroom services"
      >
        {tiles.map((t) => (
          <Link href={t.href} key={t.href}>
            <img src={photos + t.image + ".webp"} alt="" loading="lazy" />
            <div>
              <h2>{t.label}</h2>
              <span className="az-primary">{t.action}</span>
            </div>
          </Link>
        ))}
      </nav>
      {error ? (
        <p className="az-notice" role="alert">
          Stock is temporarily unavailable.{" "}
          <Link href="/stock">Try the stock page</Link>.
        </p>
      ) : (
        settings.presentation?.featuredEnabled !== false && (
          <AbazaCarRibbon
            cars={featured.slice(0, 12)}
            heading="Featured vehicles"
          />
        )
      )}
    </div>
  );
}
