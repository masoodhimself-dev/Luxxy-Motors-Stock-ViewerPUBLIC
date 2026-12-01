import { abazaDerivative } from "./abaza-assets";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { vehicleDetailPath } from "@workspace/vehicle-meta";
import { Grid2X2, List, ListFilter } from "lucide-react";
import type { Car } from "@/lib/stock-context";
import { applyStockFilters } from "@/features/stock-search/apply-filters";
import {
  type StockFilters,
  type StockFacetKey,
} from "@/features/stock-search/types";
import {
  formatPrice,
  formatMileage,
  vehicleDisplayTitle,
  getThumbnailUrl,
} from "@/lib/utils";
import { stockBudgetOptions } from "@/lib/stock-budget-options";
import { vehicleContent } from "@/lib/vehicle-content";
import { rememberStockPosition } from "@/lib/browse-session";
import { SaveCarButton } from "../saved-car-controls";
import { AbazaPageTitle, abazaMakeLogo, AbazaSpecIcon } from "./abaza-assets";
import { stockVariant } from "@/lib/stock-presentation";
import { deliveryPriceQualification } from "@/lib/delivery-estimate";

export function AbazaFacts({
  car,
  full = false,
}: {
  car: Car;
  full?: boolean;
}) {
  const rows = [
    ["Make", car.make],
    ["Model", car.model],
    ["Body", car.bodyType],
    [
      "Mileage",
      car.mileage == null ? car.mileageText : formatMileage(car.mileage),
    ],
    ["Year", car.year],
    ["Fuel", car.fuel],
    ["Gearbox", car.transmission],
    ["Engine", car.engineSize || (car.engineCC && car.engineCC + " cc")],
    ...(full
      ? [
          ["Colour", car.colour],
          ["Seats", car.seats],
          ["Doors", car.doors],
          ["Owners", car.owners],
        ]
      : []),
  ];
  return (
    <dl className="az-facts">
      {rows
        .filter(([, value]) => !full || value != null)
        .map(([label, value]) => (
          <div key={String(label)}>
            <dt>
              <AbazaSpecIcon label={String(label)} />
              <span>{label}</span>
            </dt>
            <dd>{value || "Unlisted"}</dd>
          </div>
        ))}
    </dl>
  );
}

function Listing({
  car,
  priority,
  compare,
}: {
  car: Car;
  priority: boolean;
  compare: { selected: boolean; disabled: boolean; toggle: () => void };
}) {
  const href = vehicleDetailPath(car),
    title = vehicleDisplayTitle(car),
    photo = getThumbnailUrl(car);
  const variant = abazaDerivative(stockVariant(car), car.engineSize),
    logo = abazaMakeLogo(car.make);
  const description = vehicleContent(car).description?.trim();
  const record = () => rememberStockPosition(car.id);
  const [failed, setFailed] = useState(false);
  return (
    <article className="az-listing vehicle-card">
      <h3>
        {logo && <img src={logo} alt="" />}
        <Link href={href} onClick={record}>
          {title}
          {variant &&
            !title.toLowerCase().includes(variant.toLowerCase()) &&
            " " + variant}
        </Link>
      </h3>
      <div className="az-list-price">
        {car.price ? formatPrice(car.price, car.currency) : "Price on request"}
        <small>{deliveryPriceQualification(car.priceType)}</small>
      </div>
      <Link
        className="az-list-photo"
        href={href}
        aria-label={"View " + title}
        onClick={record}
      >
        {photo && !failed ? (
          <img
            src={photo}
            alt={title}
            loading={priority ? "eager" : "lazy"}
            onError={() => setFailed(true)}
          />
        ) : (
          <span>Photographs unavailable</span>
        )}
        {car.inventoryStatus === "reserved" && <strong>Reserved</strong>}
      </Link>
      <div className="az-list-info">
        <AbazaFacts car={car} />
        {description && <p>{description}</p>}
        <div className="az-list-tools">
          <SaveCarButton car={car} variant="inline" />
          <button
            type="button"
            onClick={compare.toggle}
            aria-pressed={compare.selected}
            disabled={compare.disabled}
          >
            {compare.selected ? "Remove from comparison" : "Compare"}
          </button>
        </div>
        <Link href={href} onClick={record} className="az-button">
          View details
        </Link>
      </div>
    </article>
  );
}
type Props = {
  cars: Car[];
  results: Car[];
  filters: StockFilters;
  onChange: (patch: Partial<StockFilters>) => void;
  clear: () => void;
  location: string;
  dealer: string;
  error: string | null;
  retry: () => void;
  view: string;
  setView: (view: "cards" | "compact") => void;
  compare: (car: Car) => {
    selected: boolean;
    disabled: boolean;
    toggle: () => void;
  };
  children: ReactNode;
};
export function AbazaStock({
  cars,
  results,
  filters,
  onChange,
  clear,
  location,
  dealer,
  error,
  retry,
  view,
  setView,
  compare,
  children,
}: Props) {
  const [panel, setPanel] = useState(false),
    [perPage, setPerPage] = useState(20),
    [page, setPage] = useState(1);
  const trigger = useRef<HTMLButtonElement>(null);
  const filterDialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(panel)filterDialog.current?.showModal();},[panel]);
  const facets = useMemo(
    () => applyStockFilters(cars, filters).facets,
    [cars, filters],
  );
  const current = Math.min(
    page,
    Math.max(1, Math.ceil(results.length / perPage)),
  );
  const change = (patch: Partial<StockFilters>) => {
    setPage(1);
    onChange(patch);
  };
  const facet = (key: StockFacetKey, label: string) => (
    <label key={key}>
      {label}
      <select
        aria-label={label}
        value={filters[key] || ""}
        onChange={(e) =>
          change({
            [key]: e.target.value,
            ...(key === "make" ? { model: "" } : {}),
          })
        }
      >
        <option value="">Any {label.toLowerCase()}</option>
        {filters[key] && !facets[key].some((f) => f.value === filters[key]) && (
          <option>{filters[key]}</option>
        )}
        {facets[key].map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>
    </label>
  );
  const price = (key: "minPrice" | "maxPrice", label: string) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={filters[key]}
        onChange={(e) => change({ [key]: e.target.value })}
      >
        <option value="">Any price</option>
        {stockBudgetOptions(cars, filters[key]).map((n) => (
          <option key={n} value={n}>
            {formatPrice(n)}
          </option>
        ))}
      </select>
    </label>
  );
  const close = () => {
    setPanel(false);
    trigger.current?.focus();
  };
  return (
    <div className="az-stock" data-stock-template="abaza">
      <AbazaPageTitle kind="stock" title="Used cars for sale" />
      <div className="az-content">
        <p className="az-stock-intro">
          Browse our selection of used cars{location && " in " + location}. If
          you can’t find what you’re looking for,{" "}
          <Link href="/contact">contact {dealer}</Link>.
        </p>
        <div className="az-toolbar">
          <button
            type="button"
            ref={trigger}
            aria-expanded={panel}
            aria-controls="az-filter-panel"
            onClick={() => setPanel(!panel)}
            className="az-button"
          >
            <ListFilter size={18} />
            Filter results
          </button>
          <label>
            Sort by
            <select
              aria-label="Sort by"
              value={filters.sort}
              onChange={(e) =>
                change({ sort: e.target.value as StockFilters["sort"] })
              }
            >
              {[
                ["", "Recommended"],
                ["price-desc", "Price high to low"],
                ["price-asc", "Price low to high"],
                ["year-desc", "Newest year"],
                ["year-asc", "Oldest year"],
                ["mileage-asc", "Lowest mileage"],
                ["mileage-desc", "Highest mileage"],
                ["arrival-desc", "Latest arrival"],
              ].map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Results
            <select
              aria-label="Results per page"
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 20, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className="az-view">
            <button
              type="button"
              aria-label="List view"
              aria-pressed={view !== "cards"}
              onClick={() => setView("compact")}
            >
              <List />
            </button>
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={view === "cards"}
              onClick={() => setView("cards")}
            >
              <Grid2X2 />
            </button>
          </div>
        </div>
        {panel && (
          <dialog ref={filterDialog} id="az-filter-panel" aria-label="Filter results" className="az-filter-panel" onClose={close} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}}>
            <header><h2>Filter results</h2><button type="button" onClick={close} aria-label="Close filters">×</button></header>
            <div className="az-filter-fields">
              {facet("make", "Make")}
              {facet("model", "Model")}
              {price("minPrice", "Minimum price")}
              {price("maxPrice", "Maximum price")}
            </div>
            <details>
              <summary>More filters</summary>
              <div className="az-filter-fields">
                {facet("bodyType", "Body type")}
                {facet("fuel", "Fuel")}
                {facet("transmission", "Gearbox")}
                {facet("colour", "Colour")}
                {facet("engine", "Engine")}
                {facet("seats", "Seats")}
                <label>
                  Year
                  <select
                    value={filters.year || ""}
                    onChange={(e) => change({ year: e.target.value })}
                  >
                    <option value="">Any year</option>
                    {[...new Set(cars.map((c) => c.year).filter(Boolean))]
                      .sort()
                      .reverse()
                      .map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Maximum mileage
                  <input
                    type="number"
                    min="0"
                    value={filters.mileage || ""}
                    onChange={(e) => change({ mileage: e.target.value })}
                  />
                </label>
                <label>
                  Keywords
                  <input
                    value={filters.search}
                    onChange={(e) => change({ search: e.target.value })}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={filters.ulez}
                    onChange={(e) => change({ ulez: e.target.checked })}
                  />{" "}
                  ULEZ compliant
                </label>
              </div>
            </details>
            <button type="button" className="az-button" onClick={close}>
              Show {results.length} results
            </button>
            <button
              type="button"
              onClick={() => {
                clear();
                setPage(1);
              }}
            >
              Clear filters
            </button>
          </dialog>
        )}
        {error ? (
          <p role="alert">
            Stock couldn’t load. <button onClick={retry}>Try again</button>
          </p>
        ) : results.length ? (
          <>
            <div className="az-listings" data-grid={view === "cards"}>
              {results
                .slice((current - 1) * perPage, current * perPage)
                .map((car, i) => (
                  <Listing
                    key={car.id}
                    car={car}
                    priority={i === 0}
                    compare={compare(car)}
                  />
                ))}
            </div>
            <nav className="az-pages" aria-label="Stock pages">
              <button
                disabled={current <= 1}
                onClick={() => {
                  setPage(current - 1);
                  trigger.current?.focus();
                }}
              >
                Previous
              </button>
              <span>
                Page {current} of {Math.ceil(results.length / perPage)} ·{" "}
                {results.length} cars
              </span>
              <button
                disabled={current * perPage >= results.length}
                onClick={() => {
                  setPage(current + 1);
                  trigger.current?.focus();
                }}
              >
                Next
              </button>
            </nav>
          </>
        ) : (
          <p>
            No cars match these filters.{" "}
            <button onClick={clear}>Clear filters</button>
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
