import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { isUKNumberPlate } from "@workspace/vehicle-meta";
import { Button } from "./ui/button";
import { dvsaVehicleName } from '@/lib/dvsa-vehicle-name';
import { MakeLogo } from './make-logo';
import { CalendarDays } from 'lucide-react';
import { Search } from './icons';
import { lookupPartExchangeCar, type PartExchangeMotDetailsResult } from '@/lib/part-exchange-lookup';
export type { PartExchangeMotDetailsResult } from '@/lib/part-exchange-lookup';
import "./part-exchange-mot-details.css";

const normalise = (value: string) => value.toUpperCase().replace(/[\s-]/g, "");
const dateLabel = (value: string) =>
  new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London",
  });

const readable = (value: string) => value[0].toUpperCase() + value.slice(1).toLowerCase();

function VehicleFacts({ details, borz }: { details: PartExchangeMotDetailsResult; borz: boolean }) {
  const { vehicle } = details;
  const facts = [
    vehicle.registrationDate
      ? ['First registered', dateLabel(vehicle.registrationDate)]
      : ['Year of manufacture', vehicle.year],
    ['Fuel', vehicle.fuel && readable(vehicle.fuel)],
    ['Colour', vehicle.colour && readable(vehicle.colour)],
    ['Engine', vehicle.engineCapacity ? `${vehicle.engineCapacity.toLocaleString('en-GB')} cc` : null],
    ['CO₂ emissions', vehicle.co2Emissions != null ? `${vehicle.co2Emissions} g/km` : null],
    ['Emissions standard', vehicle.euroStatus && readable(vehicle.euroStatus)],
    ['Road tax', vehicle.taxStatus],
    ['Tax due', vehicle.taxStatus === 'Taxed' && vehicle.taxDueDate ? dateLabel(vehicle.taxDueDate) : null],
  ].filter(([, value]) => Boolean(value));
  const summary = [
    vehicle.year && ['Year built', vehicle.year],
    vehicle.fuel && ['Fuel', readable(vehicle.fuel)],
    vehicle.colour && ['Colour', readable(vehicle.colour)],
  ].filter((fact): fact is [string, string | number] => Array.isArray(fact));
  const specifications = facts.length > 0 && <dl className="part-exchange-vehicle-record__details">
    {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
  return <section className="part-exchange-vehicle-record" aria-label="Your vehicle">
    <header className="part-exchange-vehicle-record__heading">
      <MakeLogo make={vehicle.make} size={32} />
      <h3 data-testid="part-exchange-found-model">{dvsaVehicleName(vehicle)}</h3>
    </header>
    {borz && summary.length > 0 && <dl className="borz-vehicle-summary" aria-label="DVLA vehicle details">
      {summary.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
    {!borz && specifications}
    <MotFacts details={details} borz={borz} />
    {borz && specifications && <details className="borz-valuation-specs">
      <summary>Vehicle details</summary>
      {specifications}
    </details>}
  </section>;
}

function MotFacts({ details, borz }: { details: PartExchangeMotDetailsResult; borz: boolean }) {
  const mot = details.mot;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const today = ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join("-");
  const due = mot?.dueDate;
  const first =
    mot?.firstTest &&
    !mot.lastTestDate &&
    !mot.lastPassedDate &&
    !mot.latestTestResult;
  const reading =
    mot?.lastReading ??
    (details.estimate?.lastTestDate && details.estimate.lastTestMileage !== null
      ? {
          date: details.estimate.lastTestDate,
          mileage: details.estimate.lastTestMileage,
          unit: "MI" as const,
        }
      : null);
  if (borz) {
    // DVSA history supplies the latest test outcome and expiry where available.
    const expiry = due ?? details.vehicle.motExpiry;
    const failed = mot?.latestTestResult === "FAILED";
    const label = failed ? 'MOT needs checking'
      : expiry && expiry < today ? (first ? 'First MOT was due' : 'MOT expired')
      : first && due ? 'First MOT due' : 'MOT expiry';
    return <div className="borz-mot-expiry" aria-label="MOT expiry">
      <CalendarDays size={20} aria-hidden="true" />
      <div>
        <strong>{label}</strong>
        {expiry ? <p>{failed && 'Last recorded expiry: '}<time dateTime={expiry}>{dateLabel(expiry)}</time></p>
          : <p>Expiry date unavailable</p>}
      </div>
      {expiry && <span className="borz-mot-source">{due ? 'DVSA' : 'DVLA'}</span>}
    </div>;
  }
  return (
    <div className="part-exchange-mot-details__facts" aria-label="MOT history">
      <strong>{mot ? 'DVSA MOT history' : 'MOT'}</strong>
      {mot?.latestTestResult === "FAILED" ? (
        <p>
          MOT record needs checking.
          {due && (
            <>
              {" "}
              Last recorded expiry: <time dateTime={due}>{dateLabel(due)}</time>
              .
            </>
          )}
        </p>
      ) : due ? (
        <p>
          {first
            ? due < today
              ? "First MOT was due"
              : "First MOT due"
            : due < today
              ? "MOT expired"
              : "Next MOT due"}
          : <time dateTime={due}>{dateLabel(due)}</time>.
        </p>
      ) : details.vehicle.motExpiry ? (
        <p>DVLA recorded expiry: <time dateTime={details.vehicle.motExpiry}>{dateLabel(details.vehicle.motExpiry)}</time>.</p>
      ) : (
        <p>MOT date unavailable. You can still continue.</p>
      )}
      {reading && (
        <p>
          Last recorded mileage: {reading.mileage.toLocaleString("en-GB")}{" "}
          {reading.unit === "KM" ? "km" : "miles"} on{" "}
          <time dateTime={reading.date}>{dateLabel(reading.date)}</time>.
        </p>
      )}
    </div>
  );
}

/** Explicit lookup only. All field ownership and step gating belong to the form. */
export function PartExchangeMotDetails({
  registration,
  onDetails,
  onManualEntry,
  registrationField,
  mileage,
  mileageEstimated,
  lookupButtonRef,
  initialResult,
  lookupEnabled = true,
  borz = false,
}: {
  registration: string;
  onDetails: (details: PartExchangeMotDetailsResult) => void;
  onManualEntry: () => void;
  registrationField?: ReactNode;
  mileage?: string;
  mileageEstimated?: boolean;
  lookupButtonRef?: Ref<HTMLButtonElement>;
  initialResult?: PartExchangeMotDetailsResult;
  lookupEnabled?: boolean;
  borz?: boolean;
}) {
  const plate = normalise(registration),
    valid = plate.length <= 20 && isUKNumberPlate(plate);
  const current = useRef({ plate, onDetails, onManualEntry });
  current.current = { plate, onDetails, onManualEntry };
  const request = useRef<AbortController | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [state, setState] = useState<
    | { plate: string; status: "loading" | "error" }
    | { plate: string; status: "ready"; details: PartExchangeMotDetailsResult }
    | null
  >(null);
  function cancel() {
    request.current?.abort();
    request.current = null;
    clearTimeout(timer.current);
  }
  useEffect(() => {
    cancel();
    setState(null);
    return cancel;
  }, [plate]);
  // Only the parent’s current in-memory gate supplies this result; drafts never do.
  const retained = valid && initialResult && normalise(initialResult.registration) === plate
    ? { plate, status: "ready" as const, details: initialResult }
    : null;
  const visible = state?.plate === plate ? state : retained,
    busy = visible?.status === "loading";
  const verified = visible?.status === "ready" ? visible : retained;
  async function find() {
    if (!lookupEnabled || !valid || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState({ plate, status: "loading" });
    const active = () =>
      !controller.signal.aborted &&
      request.current === controller &&
      current.current.plate === plate;
    timer.current = setTimeout(() => {
      if (active()) {
        controller.abort();
        request.current = null;
        setState({ plate, status: "error" });
      }
    }, 12000);
    try {
      const details = await lookupPartExchangeCar(plate, controller.signal);
      if (!active()) return;
      setState({ plate, status: "ready", details });
      current.current.onDetails(details);
    } catch {
      if (active()) setState({ plate, status: "error" });
    } finally {
      if (request.current === controller) {
        clearTimeout(timer.current);
        request.current = null;
      }
    }
  }
  return (
    <div className="part-exchange-mot-details">
      <div className="part-exchange-mot-details__actions">
        {registrationField}
        <Button
          ref={lookupButtonRef}
          className={borz ? 'btn' : undefined}
          type="button"
          disabled={!lookupEnabled || !valid || busy}
          onClick={() => void find()}
        >
          <Search size={17} aria-hidden="true" />
          {busy ? "Finding your car…" : "Find my car"}
        </Button>
      </div>
      {!verified && <button
        type="button"
        className="part-exchange-mot-details__manual"
        onClick={() => {
          cancel();
          setState(null);
          current.current.onManualEntry();
        }}
      >
        Enter details manually
      </button>}
      <div aria-live="polite" aria-atomic="true" role="status" className="part-exchange-mot-details__status">
        {busy && <p>Checking your car’s details…</p>}
        {visible?.status === "error" && (
          <p>
            {verified
              ? 'We couldn’t update your car’s details. You can use the last result below or try again.'
              : 'We couldn’t find your car’s details. Check the registration and try again, or enter them manually.'}
          </p>
        )}
        {visible?.status === "ready" && <p className="sr-only">Vehicle found. Check your car’s details below.</p>}
      </div>
      {verified && <>
        <VehicleFacts details={verified.details} borz={borz} />
        {!registrationField && (verified.details.mileage === undefined
          ? <p className="part-exchange-mot-details__status">Please enter your odometer reading.</p>
          : mileageEstimated !== false && (mileage === undefined || mileage === verified.details.mileage) &&
            <p className="part-exchange-mot-details__status">Estimated mileage: {Number(verified.details.mileage).toLocaleString("en-GB")} miles. Please check your odometer.</p>)}
      </>}
    </div>
  );
}
