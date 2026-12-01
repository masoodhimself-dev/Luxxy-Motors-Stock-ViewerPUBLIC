import { AbazaFormBand } from './website-templates/abaza-form-band';
import { AbazaPageTitle } from './website-templates/abaza-assets';
import { MotMileageEstimate } from './mot-mileage-estimate';
import { supportsPrivateEnquiryPreview } from '@workspace/vehicle-meta/website-templates';
import { privateWebsitePreviewDetails } from '@/lib/private-website-preview';
import { PrivacyNoticeLink } from '@/components/privacy-notice-link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import '../pages/customer-workflows.css';
import './test-drive-booking.css';
import { findNextBookingDate } from '@/lib/next-booking-date';
import { Link } from "wouter";
import { vehicleDetailPath } from "@workspace/vehicle-meta";
import {
  useCreateEnquiry,
  useGetEnquiryAvailability,
  getEnquiryAvailability,
  getGetEnquiryAvailabilityQueryKey,
  type EnquiryInput,
} from "@workspace/api-client-react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  MapPin,
  MessageCircle,
  Phone,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { UKNumberPlate } from "@/components/uk-number-plate";
import { useDealerSettings } from "@/lib/dealer-settings-context";
import { type Car } from "@/lib/stock-context";
import { formatPrice, getThumbnailUrl, vehicleDisplayTitle, vehicleRegistrationLabel } from "@/lib/utils";
import { customerRegistrationDetails } from "@/lib/customer-vehicle-meta";
import { dealershipLocation } from "@/lib/dealership-location";
import { getVisitorId } from "@/lib/visitor";
import { trackEvent } from "@/lib/analytics";
import {
  enquiryDraftKey,
  readEnquiryDraft,
  saveEnquiryDraft,
  discardEnquiryDraft,
  type EnquiryDraft,
} from "@/lib/enquiry-draft";
import { readVehicleExchange } from "@/lib/vehicle-exchange-draft";
import {
  availableBookingDates,
  appointmentLabel,
  bookingDateLabel,
  bookingTimezone,
  defaultBookingSettings,
  londonDate,
} from "@/lib/test-drive-dates";
import { websiteText } from "@/lib/website-content";
import { getPhoneHref, getVehicleWhatsAppHref } from "@/lib/cta-helpers";

const bookingTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: bookingTimezone,
  hour: "2-digit",
  minute: "2-digit",
});

function initialDetails(vehicle?: Car): EnquiryDraft {
  const draft = readEnquiryDraft(enquiryDraftKey(vehicle?.id, "viewing"));
  if (draft) return draft;
  const contact =
    readEnquiryDraft(enquiryDraftKey(vehicle?.id, "general")) ??
    readEnquiryDraft(enquiryDraftKey(undefined, "general"));
  const exchange = readVehicleExchange(vehicle?.id);
  return {
    customerName: contact?.customerName ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    preferredContact: "email",
    message: "",
    hasPartExchange: Boolean(exchange),
    exchange: exchange ?? { registration: "", mileage: "", notes: "" },
  };
}
function messageFromError(error: unknown) {
  const response = error as { data?: { error?: string } } | null;
  return (
    response?.data?.error ||
    "We could not confirm your test drive. Your details are still here. Please try again."
  );
}
function VehiclePhoto({
  car,
  className = "",
}: {
  car: Car;
  className?: string;
}) {
  const src = getThumbnailUrl(car);
  const [failed, setFailed] = useState("");
  if (!src || failed === src) return null;
  return (
    <img
      src={src}
      alt=""
      width={160}
      height={120}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={`aspect-[4/3] shrink-0 rounded-sm bg-secondary object-contain ${className}`}
    />
  );
}

export function TestDriveBooking({
  vehicle,
  stockCars,
  isLoading = false,
  error,
  missingVehicle = false,
}: {
  vehicle?: Car;
  stockCars: Car[];
  isLoading?: boolean;
  error?: unknown;
  missingVehicle?: boolean;
}) {
  const {
    settings,
    isLoading: settingsLoading,
    isError: settingsError,
  } = useDealerSettings();
  const previewOnly = supportsPrivateEnquiryPreview(privateWebsitePreviewDetails()?.template);
  const [bookingNow, setBookingNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setBookingNow(new Date()), 60000); return () => window.clearInterval(timer); }, []);
  const configuredTitle = websiteText(settings, "viewingTitle");
  const bookingTitle = settings.presentation?.websiteTemplate === "borz" && configuredTitle.toLowerCase() === "book a test drive"
    ? "Arrange a viewing or test drive" : configuredTitle;
  const config = settings.testDriveBooking ?? defaultBookingSettings;
  const cars = stockCars.filter(
    (car) =>
      (!car.inventoryStatus || car.inventoryStatus === "available"),
  );
  const currentCar =
    vehicle && cars.some((car) => car.id === vehicle.id) ? vehicle : undefined;
  const [choosingCar, setChoosingCar] = useState(false);
  const [choiceId, setChoiceId] = useState(vehicle?.id ?? "");
  const [carSearch, setCarSearch] = useState("");
  const [resultLimit, setResultLimit] = useState(4);
  const searchWords = carSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matchingCars = cars.filter((car) => {
    const searchable = [vehicleDisplayTitle(car), car.make, car.model, car.year, vehicleRegistrationLabel(car)].filter(Boolean).join(" ").toLowerCase();
    const compact = searchable.replace(/\s/g, "");
    return searchWords.every(word => searchable.includes(word) || compact.includes(word));
  });
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [details, setDetails] = useState(() => initialDetails(vehicle));
  const [draftSaved, setDraftSaved] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const today = londonDate(bookingNow);
  const dates = useMemo(() => availableBookingDates(config, bookingNow), [config, today]);
  const [selectedDate, setSelectedDate] = useState(
    () => dates[0] ?? londonDate(),
  );
  // Keep nearby dates in a stable group and offer the other dates separately.
  const dateWindowStart = Math.floor(Math.max(dates.indexOf(selectedDate), 0) / 5) * 5;
  const quickDates = dates.slice(dateWindowStart, dateWindowStart + 5);
  const otherDates = dates.filter(date => !quickDates.includes(date));
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const errorMessage = useRef<HTMLDivElement>(null);
  const mutation = useCreateEnquiry();
  const busy = mutation.isPending;
  const key = enquiryDraftKey(currentCar?.id, "viewing");
  const keysUsed = useRef(new Set<string>());
  const initialRender = useRef(true);
  const restoredCar = useRef(vehicle?.id ?? "");
  const restoringDraft = useRef(false);
  const submitting = useRef(false);
  const pickingCar = choosingCar || !currentCar;
  const availability = useGetEnquiryAvailability(
    { date: selectedDate },
    {
      query: {
        queryKey: getGetEnquiryAvailabilityQueryKey({ date: selectedDate }),
        enabled:
          !pickingCar &&
          !isLoading &&
          !error &&
          !settingsLoading &&
          !settingsError &&
          config.enabled &&
          dates.includes(selectedDate) &&
          !mutation.isSuccess,
        staleTime: 15_000,
        refetchOnWindowFocus: true,
      },
    },
  );
  const slots = availability.data?.slots.filter((slot) => slot.available) ?? [];
  const nextBookingDate = dates.find(date => date > selectedDate);
  const [findingNextDate, setFindingNextDate] = useState(false);
  const [nextDateMessage, setNextDateMessage] = useState('');
  const nextDateRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    nextDateRequest.current?.abort(); nextDateRequest.current = null;
    setFindingNextDate(false); setNextDateMessage('');
    return () => { nextDateRequest.current?.abort(); };
  }, [selectedDate, currentCar?.id, pickingCar, mutation.isSuccess]);
  async function checkNextAvailableDate() {
    if (findingNextDate || formDisabled) return;
    const request = new AbortController(); nextDateRequest.current?.abort(); nextDateRequest.current = request;
    setFindingNextDate(true); setNextDateMessage('Checking the next available dates…');
    try {
      const date = await findNextBookingDate(dates, selectedDate, (date, signal) => getEnquiryAvailability({ date }, { signal }), request.signal);
      if (request.signal.aborted || nextDateRequest.current !== request) return;
      if (date) { setSelectedSlot(null); setSelectedDate(date); }
      else setNextDateMessage('No available times were found in the next 14 booking dates. Please ask us about a time.');
    } catch { if (!request.signal.aborted) setNextDateMessage('We couldn’t check the next dates. Please try again or ask us about a time.'); }
    finally { if (nextDateRequest.current === request) { setFindingNextDate(false); nextDateRequest.current = null; } }
  }
  const selectedTime = slots.find((slot) => slot.startAt === selectedSlot);
  const location = dealershipLocation(settings.address);
  const approval = config.confirmationMode === "approval";
  const formDisabled =
    busy || settingsLoading || settingsError || isLoading || Boolean(error);
  const exchangeMessage = settings.partExchange?.enabled && details.hasPartExchange
    ? [
        "Part exchange",
        `Registration: ${details.exchange.registration.trim().toUpperCase()}`,
        `Approximate mileage: ${details.exchange.mileage} miles`,
        details.exchange.notes.trim() &&
          `Notes: ${details.exchange.notes.trim()}`,
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  useEffect(() => {
    if (!dates.includes(selectedDate)) {
      setSelectedDate(dates[0] ?? londonDate());
      setSelectedSlot(null);
    }
  }, [dates, selectedDate]);
  useEffect(() => {
    setSelectedSlot(null);
  }, [selectedDate, currentCar?.id]);
  useEffect(() => {
    if (
      availability.data &&
      selectedSlot &&
      !availability.data.slots.some(
        (slot) => slot.startAt === selectedSlot && slot.available,
      )
    )
      setSelectedSlot(null);
  }, [availability.data, selectedSlot]);
  useEffect(() => {
    if (!currentCar || restoredCar.current) return;
    restoredCar.current = currentCar.id;
    restoringDraft.current = true;
    setDetails(initialDetails(currentCar));
  }, [currentCar?.id]);
  useEffect(() => {
    if (restoringDraft.current) {
      restoringDraft.current = false;
      return;
    }
    if (mutation.isSuccess || !currentCar) return;
    if (
      details.customerName ||
      details.email ||
      details.phone ||
      details.message ||
      details.exchange.registration
    ) {
      keysUsed.current.add(key);
      setDraftSaved(saveEnquiryDraft(key, details));
    }
  }, [details, key, mutation.isSuccess, currentCar?.id]);
  useEffect(() => {
    if (isLoading || settingsLoading) return;
    if (initialRender.current) {
      initialRender.current = false;
      return;
    }
    if (step === 2 && !pickingCar && !mutation.isSuccess)
      nameInput.current?.focus();
    else {
      heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
      heading.current?.focus({ preventScroll: true });
    }
  }, [step, pickingCar, mutation.isSuccess, isLoading, settingsLoading]);
  useEffect(() => {
    if (mutation.isError) errorMessage.current?.focus();
  }, [mutation.isError]);

  function changeTime() {
    mutation.reset();
    setStep(1);
    void availability.refetch();
  }
  function update(
    field: "customerName" | "email" | "phone" | "message",
    value: string,
  ) {
    setDetails((old) => ({ ...old, [field]: value }));
    if (field === "phone") setPhoneError("");
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTime || availability.isFetching || availability.isError || formDisabled) return;
    const phone = details.phone.trim().replace(/[\s().\-/]/g, "");
    if (!/^\+?\d{7,15}$/.test(phone)) {
      setPhoneError(
        "Enter a phone number with 7–15 digits, including the country code if outside the UK.",
      );
      document.getElementById("booking-phone")?.focus();
      return;
    }
    if (!details.customerName.trim() || !details.email.trim()) return;
    setStep(3);
  }
  function confirm() {
    if (
      previewOnly ||
      submitting.current ||
      busy ||
      !currentCar ||
      !selectedSlot ||
      !selectedTime ||
      availability.isFetching ||
      availability.isError ||
      formDisabled
    )
      return;
    const data: EnquiryInput = {
      vehicleId: currentCar.id,
      type: "viewing",
      customerName: details.customerName.trim(),
      email: details.email.trim(),
      phone: details.phone.trim().replace(/[\s().\-/]/g, ""),
      preferredContact: "email",
      message: [
        details.message.trim() ||
          `Test drive for ${appointmentLabel(selectedSlot)}.`,
        exchangeMessage,
      ]
        .filter(Boolean)
        .join("\n\n"),
      appointmentAt: selectedSlot,
      visitorId: getVisitorId(),
      partExchange: settings.partExchange?.enabled && details.hasPartExchange
        ? {
            registration: details.exchange.registration.trim().toUpperCase(),
            mileage: Number(details.exchange.mileage),
            condition: null,
          }
        : null,
    };
    submitting.current = true;
    trackEvent("enquiry_submitted", {
      enquiry_type: "viewing",
      vehicle_context: true,
      preferred_contact: "email",
    });
    mutation.mutate(
      { data },
      {
        onSuccess: () => {
          keysUsed.current.forEach(discardEnquiryDraft);
          discardEnquiryDraft(key);
          setDraftSaved(false);
          trackEvent("enquiry_completed", {
            enquiry_type: "viewing",
            vehicle_context: true,
            preferred_contact: "email",
          });
        },
        onError: () => {
          void availability.refetch();
        },
        onSettled: () => {
          submitting.current = false;
        },
      },
    );
  }

  const selectedCarCard = currentCar && (
    <div
      className={`booking-car grid items-center gap-3 border-b border-border pb-5 sm:gap-5${step > 1 || mutation.isSuccess ? ' booking-car-compact' : ''}`}
      data-testid="card-enquiry-vehicle"
    >
      <VehiclePhoto car={currentCar} className="w-24 sm:w-32" />
      <div className="booking-car-identity min-w-0 flex-1">
        {step === 1 && !mutation.isSuccess && <p className="text-xs text-muted-foreground">Your selected car</p>}
        <p className="booking-car-name mt-1 text-base font-semibold leading-snug sm:text-lg">
          {vehicleDisplayTitle(currentCar)}
        </p>
        <p className="booking-car-meta mt-1 text-sm text-muted-foreground">
          {[customerRegistrationDetails(currentCar), currentCar.transmission]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="booking-car-actions mt-1 flex flex-wrap items-center justify-between gap-x-3">
          <p className="booking-car-price font-semibold tabular-nums">
            {currentCar.price != null
              ? formatPrice(currentCar.price, currentCar.currency)
              : "Price on application"}
          </p>
          {!mutation.isSuccess && (
            <button
              type="button"
              disabled={busy}
              className="min-h-11 text-sm underline underline-offset-4"
              onClick={() => {
                setChoiceId(currentCar.id);
                setCarSearch("");
                setResultLimit(4);
                setChoosingCar(true);
              }}
            >
              Change car
            </button>
          )}
        </div>
      </div>
    </div>
  );
  const visitDetails = (
    <div className="space-y-3 text-sm leading-6">
      <p className="flex items-center gap-2 font-semibold">
        <MapPin className="h-4 w-4" aria-hidden="true" />
        {settings.identity.name}
      </p>
      {location.isSample ? (
        <p className="text-muted-foreground">
          Sample showroom address. Confirm our location with us before
          travelling.
        </p>
      ) : (
        <p>
          {location.lines.join(", ") ||
            "Contact us to confirm our showroom address."}
        </p>
      )}
      {settings.presentation?.visitInstructions && (
        <p className="text-muted-foreground">
          {settings.presentation.visitInstructions}
        </p>
      )}
      {settings.presentation?.parkingInstructions && (
        <p className="text-muted-foreground">
          {settings.presentation.parkingInstructions}
        </p>
      )}
      {config.instructions.trim() && (
        <div>
          <p className="font-semibold">Before your visit</p>
          <p className="whitespace-pre-line text-muted-foreground">
            {config.instructions}
          </p>
        </div>
      )}
    </div>
  );
  const timeHelpHref = `/enquire?type=general${currentCar ? `&vehicleId=${encodeURIComponent(currentCar.id)}` : ""}&searchRequest=${encodeURIComponent("Please help me arrange a test drive at another time.")}`;

  const detailsForm = <form onSubmit={review} className="mt-5 space-y-5">
                  <p className="text-sm text-muted-foreground">
                    Just the details we need to arrange your visit.
                  </p>
                  <label className="block">
                    <span className="field-label">Your name</span>
                    <Input
                      ref={nameInput}
                      autoComplete="name"
                      required
                      minLength={2}
                      pattern={".*\\S.*"}
                      maxLength={120}
                      value={details.customerName}
                      onChange={(event) =>
                        update("customerName", event.target.value)
                      }
                      data-testid="input-customer-name"
                    />
                  </label>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <label className="block">
                      <span className="field-label">Mobile number</span>
                      <Input
                        id="booking-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        value={details.phone}
                        onChange={(event) =>
                          update("phone", event.target.value)
                        }
                        aria-invalid={Boolean(phoneError)}
                        aria-describedby="booking-phone-help"
                        data-testid="input-customer-phone"
                      />
                      <span
                        id="booking-phone-help"
                        className={`mt-2 block text-xs leading-5 ${phoneError ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {phoneError ||
                          "So we can contact you about your appointment."}
                      </span>
                    </label>
                    <label className="block">
                      <span className="field-label">Email address</span>
                      <Input
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        value={details.email}
                        onChange={(event) =>
                          update("email", event.target.value)
                        }
                        data-testid="input-customer-email"
                      />
                      <span className="mt-2 block text-xs leading-5 text-muted-foreground">
                        For your confirmation and booking link.
                      </span>
                    </label>
                  </div>
                  {settings.legal?.privacyUrl && <p className="text-xs text-muted-foreground"><PrivacyNoticeLink url={settings.legal.privacyUrl} /></p>}
                  {settings.partExchange?.enabled && <div className="border-t border-border pt-3">
                    {!details.hasPartExchange ? <button type="button" className="min-h-12 text-sm font-medium underline underline-offset-4" onClick={() => setDetails(old => ({ ...old, hasPartExchange: true }))}>Add a part exchange (optional)</button> : <div>
                    <p className="text-sm font-semibold">Your part exchange</p>
                      <div
                        className="mt-4 grid gap-4 sm:grid-cols-2"
                        data-testid="enquiry-part-exchange-details"
                      >
                        <label>
                          <span className="field-label">Registration</span>
                          <UKNumberPlate
                            value={details.exchange.registration}
                            editable
                            testId="enquiry-part-exchange-plate"
                            onChange={(registration) =>
                              setDetails((old) => ({
                                ...old,
                                exchange: { ...old.exchange, registration },
                              }))
                            }
                          />
                        </label>
                        <label>
                          <span className="field-label">
                            Approximate mileage
                          </span>
                          <Input
                            required
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={1000000}
                            step={1}
                            value={details.exchange.mileage}
                            onChange={(event) =>
                              setDetails((old) => ({
                                ...old,
                                exchange: {
                                  ...old.exchange,
                                  mileage: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <div className="sm:col-span-2"><MotMileageEstimate registration={details.exchange.registration} mileage={details.exchange.mileage} onEstimate={mileage => setDetails(old => ({...old, exchange: {...old.exchange, mileage}}))} /></div>
                      </div>
                    <button type="button" className="mt-2 min-h-11 text-sm underline underline-offset-4" onClick={() => setDetails(old => ({ ...old, hasPartExchange: false }))}>Remove part exchange</button>
                    </div>}
                  </div>}
                  <details
                    className="border-t border-border"
                    open={Boolean(details.message) || undefined}
                  >
                    <summary className="min-h-12 cursor-pointer py-3 text-sm font-medium">
                      Anything you’d like us to know?{" "}
                      <span className="font-normal text-muted-foreground">
                        Optional
                      </span>
                    </summary>
                    <label>
                      <span className="sr-only">Your message</span>
                      <Textarea
                        maxLength={1200}
                        rows={3}
                        value={details.message}
                        onChange={(event) =>
                          update("message", event.target.value)
                        }
                        data-testid="textarea-enquiry-message"
                      />
                    </label>
                  </details>
                  {draftSaved && (
                    <p className="text-xs text-muted-foreground">
                      Your details are saved temporarily on this device.
                    </p>
                  )}
                  {!selectedTime ? (
                    <div role="alert" className="booking-time-notice">
                      <p>That time is no longer available. Your contact details will be kept.</p>
                      <button type="button" onClick={changeTime}>Choose another time<ArrowRight size={16} aria-hidden="true" /></button>
                    </div>
                  ) : availability.isError ? (
                    <div role="alert" className="booking-time-notice">
                      <p>We couldn’t recheck this time. Your contact details will be kept.</p>
                      <button type="button" onClick={changeTime}>Check available times<ArrowRight size={16} aria-hidden="true" /></button>
                    </div>
                  ) : availability.isFetching ? (
                    <p role="status" className="booking-time-checking">Checking your selected time…</p>
                  ) : null}
                  <Button
                    type="submit"
                    disabled={!selectedTime || availability.isFetching || availability.isError || formDisabled}
                    className="min-h-12 w-full"
                    data-testid="button-review-booking"
                  >
                    Review your booking
                    <ArrowRight size={17} />
                  </Button>
                  <button
                    type="button"
                    onClick={changeTime}
                    className="min-h-11 w-full text-sm underline underline-offset-4"
                  >
                    Back to date and time
                  </button>
                </form>;
  const reviewPanel = <section
                  className="mt-5 space-y-5"
                  data-testid="booking-review"
                >
                  <div className="border-b border-border pb-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold">
                        Your contact details
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          mutation.reset();
                          setStep(2);
                        }}
                        className="min-h-11 text-sm underline underline-offset-4"
                      >
                        Change details
                      </button>
                    </div>
                    <p className="mt-1 font-medium">{details.customerName}</p>
                    <p className="mt-1 break-words text-sm text-muted-foreground">
                      {details.phone}
                      <br />
                      {details.email}
                    </p>
                  </div>
                  {settings.partExchange?.enabled && details.hasPartExchange && (
                    <div className="text-sm">
                      <p className="font-semibold">Your part-exchange</p>
                      <p className="mt-1">
                        {details.exchange.registration.toUpperCase()} ·{" "}
                        {Number(details.exchange.mileage).toLocaleString(
                          "en-GB",
                        )}{" "}
                        miles
                      </p>
                    </div>
                  )}
                  {details.message.trim() && (
                    <div className="text-sm">
                      <p className="font-semibold">Your message</p>
                      <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">
                        {details.message}
                      </p>
                    </div>
                  )}
                  {visitDetails}
                  {approval && (
                    <p className="rounded-sm bg-secondary p-4 text-sm leading-6">
                      This is a request for your preferred time. We’ll
                      contact you to confirm before your visit.
                    </p>
                  )}
                  {mutation.isError && (
                    <div
                      ref={errorMessage}
                      tabIndex={-1}
                      role="alert"
                      data-testid="status-enquiry-error"
                      className="border-l-2 border-destructive pl-3 text-sm leading-6 text-destructive outline-none"
                    >
                      {messageFromError(mutation.error)}
                    </div>
                  )}
                  {!selectedTime && (
                    <p role="alert" className="text-sm text-destructive">
                      That time is no longer available. Choose another time
                      above; your contact details will be kept.
                    </p>
                  )}
                  {selectedTime && availability.isError && <p role="alert" className="text-sm text-destructive">We couldn’t recheck this time. Choose “Change time” and try again; your contact details will be kept.</p>}
                  {selectedTime && !availability.isError && availability.isFetching && <p role="status" className="booking-time-checking">Checking your selected time…</p>}
                  <Button
                    type="button"
                    disabled={
                      previewOnly || formDisabled || !selectedTime || availability.isFetching || availability.isError
                    }
                    onClick={confirm}
                    className="min-h-12 w-full"
                    data-testid="button-submit-enquiry"
                  >
                    {busy
                      ? "Sending your booking…"
                      : approval
                        ? "Request test drive"
                        : "Confirm test drive"}
                    {!busy && <ArrowRight size={17} />}
                  </Button>
                  <p className="text-xs leading-5 text-muted-foreground">
                    We’ll use your details to arrange this test drive and send
                    booking updates.
                  </p>
                </section>;
  const bookingReceipt = mutation.isSuccess ? (<section data-testid="status-enquiry-success">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
                {mutation.data.appointmentStatus !== "confirmed" ? (
                  <Clock3 />
                ) : (
                  <CheckCircle2 />
                )}
              </div>
              <h2
                ref={heading}
                tabIndex={-1}
                className="booking-step-heading text-2xl font-semibold outline-none sm:text-3xl"
              >
                {mutation.data.appointmentStatus !== "confirmed"
                  ? "We’ve received your test-drive request"
                  : "Your test drive is booked"}
              </h2>
              <p className="mt-3 text-muted-foreground">
                {mutation.data.appointmentStatus !== "confirmed"
                  ? "We’ll check your requested time and contact you to confirm. Please wait for confirmation before travelling."
                  : "We look forward to meeting you. Your appointment details are below."}
              </p>
              <div className="mt-6">{selectedCarCard}</div>
              <p className="mt-5 flex items-start gap-3 font-semibold">
                <CalendarDays className="mt-0.5 h-5 w-5 shrink-0" />
                {appointmentLabel(mutation.data.appointmentAt || selectedSlot!)}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {mutation.data.appointmentDurationMinutes ??
                  config.durationMinutes}{" "}
                minutes
              </p>
              <div className="mt-5 border-y border-border py-5 text-sm leading-6">
                <p className="font-semibold">
                  {mutation.data.customerNotificationStatus === "sent"
                    ? mutation.data.appointmentStatus === "confirmed"
                      ? "Confirmation email sent"
                      : "Request email sent"
                    : "Your booking details are saved here"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {mutation.data.customerNotificationStatus === "sent"
                    ? `We sent the details to ${details.email.trim()}.`
                    : "We haven’t sent your email yet. Save the booking link below, or contact us for help."}
                </p>
              </div>
              <div className="my-5 flex flex-wrap gap-3">
                {mutation.data.appointmentStatus === "confirmed" &&
                  mutation.data.calendarIcs && (
                    <Button asChild variant="outline">
                      <a
                        data-testid="link-download-calendar"
                        href={`data:text/calendar;charset=utf-8,${encodeURIComponent(mutation.data.calendarIcs)}`}
                        download="test-drive.ics"
                      >
                        <CalendarPlus size={17} />
                        Add to calendar
                      </a>
                    </Button>
                  )}
                {mutation.data.managePath && (
                  <Button asChild variant="outline">
                    <Link href={mutation.data.managePath}>
                      Manage test drive
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline">
                  {location.directions ? (
                    <a
                      href={location.directions}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Get directions
                    </a>
                  ) : (
                    <Link href="/contact">Directions & opening hours</Link>
                  )}
                </Button>
              </div>
              {visitDetails}
            </section>) : null;
  if (settings.presentation?.websiteTemplate === "abaza" && bookingReceipt) return <><AbazaPageTitle kind="booking" title={bookingTitle}/><AbazaFormBand title="Your appointment">{bookingReceipt}</AbazaFormBand></>;
  if(settings.presentation?.websiteTemplate==='abaza' && !mutation.isSuccess){
    const choice=cars.find(c=>c.id===choiceId);
    return <div className="az-booking" data-abaza-page="booking"><AbazaPageTitle kind="booking" title={bookingTitle}/>
      <section className="az-editorial"><h2 className="az-heading">Arrange a test drive</h2><p>{websiteText(settings,'viewingDescription')}</p>{missingVehicle&&<p role="status">Your previous vehicle is unavailable. Choose another car below.</p>}</section>
      <AbazaFormBand title={pickingCar?'Choose your vehicle':step===1?'Date and time':step===2?'Your details':'Review your booking'}>
      {previewOnly&&<p className="az-test-note">{import.meta.env.VITE_ABAZA_TEST_SITE==='true'?'Test showroom.':'Private preview.'} You can choose a car and time here. Booking confirmation is disabled.</p>}
      {isLoading||settingsLoading?<p role="status">Loading booking details…</p>:error||settingsError||!config.enabled?<p>Online booking is unavailable. <Link href={timeHelpHref}>Ask about a test drive</Link>.</p>:pickingCar?<section data-testid="viewing-vehicle-required">
        <label className="az-vehicle-select">Vehicle<select value={choiceId} onChange={e=>setChoiceId(e.target.value)}><option value="">Select from our stock</option>{cars.map(c=><option key={c.id} value={c.id}>{c.year} {vehicleDisplayTitle(c)} · {c.price?formatPrice(c.price,c.currency):'Price on request'}</option>)}</select></label>
        {choice&&<><div className="az-book-car"><VehiclePhoto car={choice} className="az-book-photo"/><div><strong>{vehicleDisplayTitle(choice)}</strong><p>{[customerRegistrationDetails(choice),choice.transmission].filter(Boolean).join(' · ')}</p></div></div>
        <Link className="az-primary" href={'/enquire?type=viewing&vehicleId='+encodeURIComponent(choice.id)} onClick={()=>{setChoosingCar(false);setStep(1);setSelectedSlot(null);mutation.reset();}}>Choose date and time</Link></>}
        {!cars.length&&<p>No cars are available for a test drive. <Link href="/contact">Contact us</Link>.</p>}
      </section>:<><div className="az-book-car"><VehiclePhoto car={currentCar!} className="az-book-photo"/><div><strong>{vehicleDisplayTitle(currentCar!)}</strong><p>{customerRegistrationDetails(currentCar!)}</p><button type="button" disabled={busy} onClick={()=>{setChoiceId(currentCar!.id);setChoosingCar(true);}}>Change car</button></div></div>
       {step===1?<section data-testid="section-viewing-availability"><label className="az-vehicle-select">Appointment date<select data-testid="select-viewing-date" value={selectedDate} onChange={e=>setSelectedDate(e.target.value)}>{dates.map(d=><option key={d} value={d}>{bookingDateLabel(d)}</option>)}</select></label>
       <h3>Available times</h3>{availability.isFetching?<p role="status">Checking available times…</p>:availability.isError?<button type="button" onClick={()=>void availability.refetch()}>Retry availability</button>:slots.length?<div className="az-times" data-testid="group-viewing-slots">{slots.map(slot=><button type="button" key={slot.startAt} aria-pressed={selectedSlot===slot.startAt} onClick={()=>setSelectedSlot(slot.startAt)}>{bookingTimeFormat.format(new Date(slot.startAt))}</button>)}</div>:<p>No times are available on this date. {nextBookingDate&&<button type="button" onClick={()=>void checkNextAvailableDate()} disabled={findingNextDate}>{findingNextDate?'Checking…':'Find next available date'}</button>}</p>}
       <button className="az-primary" data-testid="button-continue-to-details" disabled={!selectedTime||formDisabled||availability.isFetching||availability.isError} onClick={()=>setStep(2)}>Continue to your details</button></section>:step===2?detailsForm:reviewPanel}</>}
      </AbazaFormBand></div>;
  }
  return (
    <div className="booking-page bg-background px-4 pb-14 pt-5 sm:px-6 sm:py-10">
      {settings.presentation?.websiteTemplate==='abaza' && <AbazaPageTitle kind="booking" title={bookingTitle}/>}
      <div className="booking-shell mx-auto">
        {settings.presentation?.websiteTemplate!=='abaza' && <><Link
          href={currentCar ? vehicleDetailPath(currentCar) : "/stock"}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {currentCar ? "Back to the car" : "Browse Stock"}
        </Link>
        <header className="booking-intro mb-6 mt-3 sm:mb-8">
          <p className="luxxy-kicker">Visit {settings.identity.name}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {bookingTitle}
          </h1>
          <p className="mt-3 max-w-lg text-base leading-7 text-muted-foreground">
            {websiteText(settings, "viewingDescription")}
          </p>
        </header></>}
        {settings.presentation?.websiteTemplate==='abaza' && <p className="az-service-intro">{websiteText(settings,'viewingDescription')}</p>}
        {previewOnly && <p className="customer-preview-note">{import.meta.env.VITE_ABAZA_TEST_SITE === 'true' ? 'Test showroom.' : 'Private preview.'} You can choose a car and time here. Booking confirmation is disabled.</p>}
        {vehicle?.inventoryStatus === "reserved" && <p role="status" className="mb-4">
          {vehicleDisplayTitle(vehicle)} is reserved. <Link className="underline" href={`/enquire?type=general&vehicleId=${encodeURIComponent(vehicle.id)}`}>Ask about availability</Link> or choose another car below.
        </p>}
        <div className={`booking-layout ${!pickingCar && !mutation.isSuccess && !isLoading && !settingsLoading && !error && !settingsError && config.enabled ? 'booking-layout-active' : ''}`}>
          {!pickingCar && !mutation.isSuccess && !isLoading && !settingsLoading && !error && !settingsError && config.enabled && <aside className="booking-context" aria-label="Your selected car and showroom">
            {selectedCarCard}
          </aside>}
        <div className="booking-panel rounded-sm border border-border bg-card p-5 sm:p-8">
          {isLoading || settingsLoading ? (
            <div role="status" className="space-y-4 py-8">
              <p>Loading your booking options…</p>
              <div className="h-24 animate-pulse bg-secondary" />
            </div>
          ) : error || settingsError ? (
            <div role="alert">
              <h2 className="text-xl font-semibold">
                We couldn’t load the booking options
              </h2>
              <p className="mt-3 text-muted-foreground">
                Please try again before choosing your appointment.
              </p>
              <Button className="mt-5" onClick={() => window.location.reload()}>
                Try again
              </Button>
            </div>
          ) : !config.enabled ? (
            <div>
              <h2 className="text-xl font-semibold">
                Arrange a test drive with us
              </h2>
              <p className="mt-3 text-muted-foreground">
                Online appointment booking is currently unavailable. Contact us
                and we’ll help you choose a time.
              </p>
              <Button asChild className="mt-5">
                <Link href={timeHelpHref}>Ask about a test drive</Link>
              </Button>
            </div>
          ) : mutation.isSuccess ? (
            bookingReceipt
          ) : pickingCar ? (
            <section data-testid="viewing-vehicle-required">
              <h2
                ref={heading}
                tabIndex={-1}
                className="booking-step-heading text-2xl font-semibold outline-none"
              >
                Choose a car
              </h2>
              {missingVehicle && (
                <p
                  className="mt-4 border-l-2 border-primary pl-3 text-sm"
                  role="status"
                >
                  That car isn’t in our current stock. Please choose another
                  one.
                </p>
              )}
              {cars.length > 4 && (
                <label className="mt-5 block">
                  <span className="field-label">Find a car</span>
                  <Input
                    type="search"
                    placeholder="Make, model or reg"
                    value={carSearch}
                    onChange={(event) => {
                      setCarSearch(event.target.value);
                      setResultLimit(4);
                    }}
                  />
                </label>
              )}
              <fieldset className="mt-5">
                <legend className="sr-only">Choose your car</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {matchingCars.slice(0, resultLimit).map((car) => (
                    <div key={car.id} className="booking-car-option">
                      <label
                        className={`flex cursor-pointer items-center gap-3 rounded-sm border p-3 focus-within:ring-2 focus-within:ring-ring ${choiceId === car.id ? "border-primary bg-secondary/60" : "border-border hover:border-primary/50"}`}
                      >
                        <input
                          type="radio"
                          name="viewing-vehicle"
                          value={car.id}
                          checked={choiceId === car.id}
                          onChange={() => setChoiceId(car.id)}
                          aria-label={`Select ${vehicleDisplayTitle(car)}`}
                          className="h-4 w-4 shrink-0 accent-primary"
                        />
                        <VehiclePhoto car={car} className="w-20" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug">
                            {vehicleDisplayTitle(car)}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {[customerRegistrationDetails(car), car.transmission]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="mt-2 text-sm font-semibold">
                            {car.price != null
                              ? formatPrice(car.price, car.currency)
                              : "Price on application"}
                          </p>
                        </div>
                      </label>
                      {choiceId === car.id && (
                        <Button asChild className="mt-2 min-h-12 w-full">
                          <Link
                            href={`/enquire?type=viewing&vehicleId=${encodeURIComponent(car.id)}`}
                            onClick={() => {
                              setChoosingCar(false);
                              setStep(1);
                              setSelectedSlot(null);
                              mutation.reset();
                            }}
                          >
                            Choose date and time <ArrowRight size={17} aria-hidden="true" />
                          </Link>
                        </Button>
                      )}
                    </div>
                    ))}
                </div>
              </fieldset>
              {matchingCars.length > resultLimit && (
                <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={() => setResultLimit(limit => limit + 4)}>
                  Show more cars
                </Button>
              )}
              {cars.length > 0 && matchingCars.length === 0 && (
                  <p className="my-5 text-sm text-muted-foreground">
                    No cars match that search. Try a different make, model or registration.
                  </p>
                )}
              {!cars.length && (
                <p className="my-6 text-muted-foreground">
                  We don’t have any cars available right now. Ask us about
                  upcoming stock.
                </p>
              )}
              {choosingCar && currentCar && (
                <button
                  type="button"
                  className="mt-3 min-h-11 w-full text-sm underline"
                  onClick={() => setChoosingCar(false)}
                >
                  Keep {vehicleDisplayTitle(currentCar)}
                </button>
              )}
            </section>
          ) : (
            <>
              <ol
                aria-label="Booking progress"
                data-step={step}
                className="booking-progress grid grid-cols-3 gap-3 border-b border-border text-xs sm:text-sm"
              >
                {["Choose a time", "Your details", "Review"].map(
                  (label, index) => (
                    <li
                      key={label}
                      aria-current={step === index + 1 ? "step" : undefined}
                      className={`flex items-center gap-2 ${step >= index + 1 ? "font-semibold text-primary" : "text-muted-foreground"}`}
                    >
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs ${step >= index + 1 ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                      >
                        {step > index + 1 ? <Check size={13} /> : index + 1}
                      </span>
                      <span className="booking-progress-label">{label}</span>
                    </li>
                  ),
                )}
              </ol>
              <h2
                ref={heading}
                tabIndex={-1}
                className="booking-step-heading scroll-mt-24 text-2xl font-semibold outline-none"
              >
                {step === 1
                  ? "Choose a time"
                  : step === 2
                    ? "How can we reach you?"
                    : "Everything look right?"}
              </h2>
              {step !== 1 && (
                <div
                  className="mt-5 flex items-center justify-between gap-3 border-b border-border pb-5"
                  data-testid="card-selected-viewing"
                >
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {approval ? "Requested time" : "Your test drive"}
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {selectedSlot
                        ? appointmentLabel(selectedSlot)
                        : "Please choose another available time"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={changeTime}
                    className="min-h-11 shrink-0 text-sm underline underline-offset-4"
                  >
                    Change time
                  </button>
                </div>
              )}
              {step === 1 && (
                <section
                  className="mt-3 min-w-0"
                  data-testid="section-viewing-availability"
                >
                  <p className="text-sm leading-6 text-muted-foreground">
                    {config.durationMinutes}-minute appointments
                    {approval ? " · We’ll confirm your request" : ""}
                  </p>
                  <div className="booking-availability-grid">
                  <div className="booking-date-column">
                  <div className="booking-date-heading">
                    <h3 className="font-semibold">Choose a date</h3>
                    {otherDates.length > 0 && <label>
                      <span className="sr-only">More test-drive dates</span>
                      <NativeSelect data-testid="select-viewing-date" value="" onChange={event => setSelectedDate(event.target.value)}>
                        <option value="" disabled>More dates</option>
                        {otherDates.map(date => <option key={date} value={date}>{new Intl.DateTimeFormat("en-GB", { timeZone: bookingTimezone, weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00Z`))}</option>)}
                      </NativeSelect>
                    </label>}
                  </div>
                  <div
                    role="group"
                    aria-label="Choose a test-drive date"
                    className="mt-5 flex gap-2 overflow-x-auto overscroll-x-contain pb-3"
                    data-testid="group-viewing-dates"
                  >
                    {quickDates.map((date) => (
                      <button
                        key={date}
                        type="button"
                        aria-pressed={date === selectedDate}
                        aria-label={`Select ${bookingDateLabel(date)}`}
                        data-testid={`button-viewing-date-${date}`}
                        onClick={() => setSelectedDate(date)}
                        className={`min-h-20 min-w-[100px] shrink-0 rounded-sm border px-3 py-3 text-left ${selectedDate === date ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary"}`}
                      >
                        <span className="block text-sm font-semibold">
                          {new Intl.DateTimeFormat("en-GB", { timeZone: bookingTimezone, weekday: "short" }).format(new Date(`${date}T12:00:00Z`))}
                        </span>
                        <span className="mt-1 block text-xs">
                          {new Intl.DateTimeFormat("en-GB", {
                            timeZone: bookingTimezone,
                            day: "numeric",
                            month: "short",
                          }).format(new Date(`${date}T12:00:00Z`))}
                        </span>
                      </button>
                    ))}
                  </div>
                  </div>
                  <div className="booking-time-column">
                  <h3 className="booking-times-heading text-sm font-semibold">Available times<span>{bookingDateLabel(selectedDate)}</span></h3>
                  {availability.isLoading || availability.isFetching ? (
                    <div
                      role="status"
                      data-testid="loading-availability"
                      className="py-5 text-sm text-muted-foreground"
                    >
                      Checking available times…
                    </div>
                  ) : availability.isError ? (
                    <div
                      role="alert"
                      data-testid="status-availability-error"
                      className="border-l-2 border-destructive pl-3 text-sm"
                    >
                      <p>We couldn’t load the times for this day.</p>
                      <button
                        type="button"
                        className="min-h-11 underline"
                        onClick={() => void availability.refetch()}
                      >
                        Try again
                      </button>
                    </div>
                  ) : slots.length ? (
                    <div
                      className="grid grid-cols-3 gap-2 sm:grid-cols-4"
                      data-testid="group-viewing-slots"
                    >
                      {slots.map((slot) => (
                        <button
                          key={slot.startAt}
                          type="button"
                          aria-pressed={selectedSlot === slot.startAt}
                          onClick={() => setSelectedSlot(slot.startAt)}
                          data-testid={`button-viewing-slot-${slot.startAt}`}
                          className={`min-h-12 rounded-sm border text-base font-medium tabular-nums ${selectedSlot === slot.startAt ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary"}`}
                        >
                          {bookingTimeFormat.format(new Date(slot.startAt))}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p
                      data-testid="status-availability-empty"
                      className="rounded-sm bg-secondary p-4 text-sm leading-6"
                    >
                      No appointments are available on this date. Choose another
                      day, or ask us to help.
                    </p>
                  )}
                  {!availability.isLoading && !availability.isFetching && (availability.isError || !slots.length) ? (
                    <div className="booking-time-recovery mt-4 flex flex-wrap items-center gap-3" aria-label="Help arranging a test drive">
                      {!availability.isError && nextBookingDate && <Button type="button" variant="outline" className="min-h-11" disabled={findingNextDate || formDisabled} onClick={() => void checkNextAvailableDate()}>{findingNextDate ? 'Checking dates…' : 'Find next available date'}<ArrowRight size={16} aria-hidden="true" /></Button>}
                      <Link href={timeHelpHref} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Ask us about a time</Link>
                      {getPhoneHref(settings) && <a href={getPhoneHref(settings)} className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"><Phone size={16} aria-hidden="true" />Call Us</a>}
                      {currentCar && getVehicleWhatsAppHref(currentCar, 'arrange a test drive', settings) && <a href={getVehicleWhatsAppHref(currentCar, 'arrange a test drive', settings)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"><MessageCircle size={16} aria-hidden="true" />WhatsApp</a>}
                    </div>
                  ) : <Link href={timeHelpHref} className="mt-3 inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">Can’t find a suitable time?</Link>}
                  {nextDateMessage && <p role="status" className="mt-3 text-sm text-muted-foreground">{nextDateMessage}</p>}
                  </div>
                  </div>
                  <div className="booking-selection-footer">
                    <div className="booking-selection-summary" data-selected={Boolean(selectedTime)} role="status" aria-live="polite" data-testid="selected-viewing-time">
                      {selectedTime ? <><CheckCircle2 aria-hidden="true" /><p><strong>{new Intl.DateTimeFormat("en-GB", { timeZone: bookingTimezone, weekday: "short", day: "numeric", month: "short" }).format(new Date(`${selectedDate}T12:00:00Z`))} at {bookingTimeFormat.format(new Date(selectedTime.startAt))}</strong><span>{config.durationMinutes} minutes</span></p></> : <><Clock3 aria-hidden="true" /><p>Choose a time to continue</p></>}
                    </div>
                  <Button
                    type="button"
                    disabled={
                      !selectedTime || availability.isFetching || availability.isError || !dates.length
                    }
                    className="booking-continue min-h-12"
                    data-testid="button-continue-to-details"
                    onClick={() => setStep(2)}
                  >
                    Continue to your details
                    <ArrowRight size={17} />
                  </Button>
                  </div>
                  <p className="booking-confirmation-note mt-3 text-xs leading-5 text-muted-foreground">
                    {approval
                      ? "We’ll check your requested time and contact you to confirm."
                      : "Your time is confirmed only after you complete the booking."}
                  </p>
                </section>
              )}
              {step === 2 && detailsForm}
              {step === 3 && reviewPanel}
            </>
          )}
        </div>
          {!pickingCar && !mutation.isSuccess && !isLoading && !settingsLoading && !error && !settingsError && config.enabled && <details className="booking-showroom">
            <summary><MapPin aria-hidden="true" /><span>Showroom &amp; visit details</span><ChevronDown aria-hidden="true" /></summary>
            <div className="booking-showroom-content"><p className="mb-3 text-sm leading-6">Please bring your driving licence. Contact our team if you have any questions before your visit.</p>{visitDetails}</div>
          </details>}
        </div>
      </div>
    </div>
  );
}
