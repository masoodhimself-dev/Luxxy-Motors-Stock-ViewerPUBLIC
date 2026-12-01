import NotFound from "@/pages/not-found";
import { useState } from "react";
import { Link } from "wouter";
import { vehicleDetailPath } from "@workspace/vehicle-meta";
import { useStock, type Car } from "@/lib/stock-context";
import { useComparisonSelection } from "../car-comparison-tray";
import { comparisonRows, comparisonRowDiffers } from "@/lib/car-comparison";
import { formatPrice, getThumbnailUrl, vehicleDisplayTitle } from "@/lib/utils";
import { AbazaPageTitle } from "./abaza-assets";
import { useDealerSettings } from "@/lib/dealer-settings-context";
import { usePageMeta } from "@/hooks/use-page-meta";
import { SaveCarButton } from "../saved-car-controls";

export function AbazaCompare() {
  const { stock, isLoading, error, retryStock } = useStock(),
    { settings } = useDealerSettings();
  const cars = stock?.cars ?? [],
    selection = useComparisonSelection(cars, true),
    [diff, setDiff] = useState(false);
  const selected = selection.comparedCars,
    rows = comparisonRows(selected).filter(
      (row) => !diff || comparisonRowDiffers(row),
    );
  usePageMeta({
    title: "Compare vehicles | " + settings.identity.name,
    description: "Compare the advertised specifications of your selected cars.",
  });
  if (settings.presentation?.websiteTemplate !== "abaza") return <NotFound />;
  return (
    <div data-abaza-page="compare">
      <AbazaPageTitle title="Compare vehicles" kind="compare" />
      <div className="az-content az-collection">
        {error ? (
          <p role="alert">
            Stock could not be loaded.{" "}
            <button onClick={retryStock}>Try again</button>
          </p>
        ) : isLoading ? (
          <p role="status">Loading cars…</p>
        ) : (
          <>
            <label className="az-add-compare">
              Add a vehicle
              <select
                value=""
                disabled={selected.length >= 3}
                onChange={(e) => {
                  if (e.target.value) selection.toggle(e.target.value);
                }}
              >
                <option value="">
                  {selected.length >= 3
                    ? "Three vehicles selected"
                    : "Choose from our stock"}
                </option>
                {cars
                  .filter((c) => !selection.selectedIds.includes(c.id))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {vehicleDisplayTitle(c)} · {c.year} ·{" "}
                      {c.price
                        ? formatPrice(c.price, c.currency)
                        : "Price on request"}
                    </option>
                  ))}
              </select>
            </label>
            {selected.length === 0 ? (
              <p>
                Select up to three cars to compare their prices, specifications
                and equipment.
              </p>
            ) : (
              <>
                <label className="az-differences">
                  <input
                    type="checkbox"
                    checked={diff}
                    onChange={(e) => setDiff(e.target.checked)}
                  />{" "}
                  Show differences only
                </label>
                <div
                  className="az-compare-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Vehicle comparison"
                >
                  <table>
                    <caption className="sr-only">
                      Selected vehicle details
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Vehicles</th>
                        {selected.map((c) => (
                          <th scope="col" key={c.id}>
                            <Link href={vehicleDetailPath(c)}>
                              {getThumbnailUrl(c) && (
                                <img src={getThumbnailUrl(c)} alt="" />
                              )}
                              {vehicleDisplayTitle(c)}
                            </Link>
                            <button onClick={() => selection.toggle(c.id)}>
                              Remove
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.key}>
                          <th scope="row">{row.label}</th>
                          {row.values.map((v, i) => (
                            <td key={selected[i].id}>{v ?? "Unlisted"}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
        <Link className="az-primary" href="/stock">
          Browse stock
        </Link>
      </div>
    </div>
  );
}

export function AbazaSaved({
  cars,
  loading,
  error,
  shared,
  unavailable,
  share,
}: {
  cars: Car[];
  loading: boolean;
  error: string | null;
  shared: boolean;
  unavailable: number;
  share?: () => void;
}) {
  return (
    <div data-abaza-page="saved">
      <AbazaPageTitle
        kind="saved"
        title={shared ? "Shared vehicles" : "Saved vehicles"}
      />
      <div className="az-content az-collection">
        {loading ? (
          <p role="status">Loading saved vehicles…</p>
        ) : error ? (
          <p role="alert">
            We couldn’t load your saved cars.{" "}
            <button onClick={() => window.location.reload()}>Try again</button>
          </p>
        ) : cars.length ? (
          <>
            <div className="az-saved-grid">
              {cars.map((c) => (
                <article key={c.id}>
                  <Link href={vehicleDetailPath(c)}>
                    {getThumbnailUrl(c) && (
                      <img
                        src={getThumbnailUrl(c)}
                        alt={vehicleDisplayTitle(c)}
                      />
                    )}
                    <strong>
                      {c.price
                        ? formatPrice(c.price, c.currency)
                        : "Price on request"}
                    </strong>
                    <h2>{vehicleDisplayTitle(c)}</h2>
                  </Link>
                  <SaveCarButton car={c} variant="inline" />
                </article>
              ))}
            </div>
            {share && (
              <button className="az-primary" onClick={share}>
                Share these cars
              </button>
            )}
          </>
        ) : (
          <p>
            {shared
              ? "There are no available cars in this shortlist."
              : "Your saved vehicles will appear here. Choose Save on any car in stock."}
          </p>
        )}
        {unavailable > 0 && (
          <p>
            {unavailable} previously selected{" "}
            {unavailable === 1 ? "vehicle is" : "vehicles are"} no longer in
            stock.
          </p>
        )}
        <Link className="az-primary" href="/stock">
          Browse stock
        </Link>
      </div>
    </div>
  );
}
