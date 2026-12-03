import { dvsaVehicleName } from "@/lib/dvsa-vehicle-name";
import { partExchangeMinimumMileage } from "@/lib/part-exchange-lookup";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HttpApiError, useCreateEnquiry, type EnquiryInput } from '@workspace/api-client-react';
import { PartExchangeMotDetails, type PartExchangeMotDetailsResult } from './part-exchange-mot-details';
import { EnquiryCarPicker } from './enquiry-car-picker';
import { FeatureUnavailable } from './feature-unavailable';
import { useDealerFeatures } from '@/lib/dealer-features';
import { useDealerSettings } from '@/lib/dealer-settings-context';
import { getVisitorId } from '@/lib/visitor';
import { enquiryDraftKey, readEnquiryDraft } from '@/lib/enquiry-draft';
import { ArrowLeft, ArrowRight, MessageSquare, Search } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { UKNumberPlate } from '@/components/uk-number-plate';
import { PrivacyNoticeLink } from '@/components/privacy-notice-link';
import { getPhoneHref } from '@/lib/cta-helpers';
import { formatPrice, getThumbnailUrl, vehicleDisplayTitle, isUKNumberPlate } from '@/lib/utils';
import { customerRegistrationDetails } from '@/lib/customer-vehicle-meta';
import type { Car } from '@/lib/stock-context';
import { buildPartExchangeMessage, partExchangeMotSummary, type PartExchangeDetails } from '@/lib/part-exchange';
import { applyPartExchangeMotDetails, exchangeMileageIsEstimated, normaliseExchangeRegistration, updatePartExchangeAnswer, type PartExchangeAnswers } from '@/lib/part-exchange-autofill';
import { partExchangeDraftKey, readPartExchangeDraft, savePartExchangeDraft, discardPartExchangeDraft } from '@/lib/part-exchange-draft';
import { clearHomepagePartExchangeLookup, readHomepagePartExchangeLookup, readHomepagePartExchangeRegistration } from '@/lib/homepage-part-exchange';
import './part-exchange-form.css';

const steps = ['Your car', 'Contact & review'];
const emptyDetails: PartExchangeDetails = { registration: '', makeModel: '', mileage: '', condition: '', conditionNotes: '', keys: '', v5: '', serviceHistory: '', name: '', phone: '', email: '' };
type Gate = { registration: string; mode: 'lookup'; result: PartExchangeMotDetailsResult } | { registration: string; mode: 'manual' };
type MessageDraft = { text: string; source: string; edited: boolean };
const emptyMessage: MessageDraft = { text: '', source: '', edited: false };
const phoneValid = (value: string) => /^\+?\d{7,15}$/.test(value.replace(/[\s().\-/]/g, ''));

export function PartExchangeForm({ vehicle, stockCars, initialRegistration, findOnArrival = false, readOnly = false, borz = false }: { vehicle?: Car; stockCars: Car[]; initialRegistration?: string; findOnArrival?: boolean; readOnly?: boolean; borz?: boolean }) {
  const { settings } = useDealerSettings();
  const features = useDealerFeatures();
  const available = settings.partExchange?.enabled && features.enabled('partExchange') && features.enabled('publicEnquiries');
  const mutation = useCreateEnquiry();
  const submitting = useRef(false);
  const [answers, setAnswers] = useState<PartExchangeAnswers>({ details: { ...emptyDetails } });
  const { details, autofill } = answers;
  const [gate, setGate] = useState<Gate | null>(null);
  const [lookupNotice, setLookupNotice] = useState('');
  const [step, setStep] = useState(0), [furthestStep, setFurthestStep] = useState(0);
  const [vehicleId, setVehicleId] = useState<string | null>(vehicle?.id ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const [messageDraft, setMessageDraft] = useState<MessageDraft>(emptyMessage);
  const [serverMileageError, setServerMileageError] = useState('');
  const [nameError, setNameError] = useState('');
  const nameInput = useRef<HTMLInputElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const lookupButton = useRef<HTMLButtonElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const activePlate = useRef(''), vehicleTouched = useRef(false), skipDraftSave = useRef(false), hasMounted = useRef(false);
  const draftKey = partExchangeDraftKey(vehicle?.id);
  const homepageSeed = useRef<{ key: string; registration: string; result: PartExchangeMotDetailsResult | null } | null>(null);
  const registration = normaliseExchangeRegistration(details.registration);
  activePlate.current = registration;
  const hasCurrentCar = Boolean(gate && gate.registration === registration && isUKNumberPlate(registration));
  const currentCars = stockCars.filter(car => !['sold', 'archived', 'hidden'].includes(String(car.inventoryStatus)));
  const selectedVehicle = currentCars.find(car => car.id === vehicleId);
  const targetReady = Boolean(selectedVehicle) || vehicleId === null;
  const minimumMileage = partExchangeMinimumMileage(gate?.mode === 'lookup' && hasCurrentCar ? gate.result.mot : null);
  const mileageTooLow = details.mileage !== '' && Number(details.mileage) < minimumMileage;
  const mileageValid = details.mileage !== '' && Number.isInteger(Number(details.mileage)) && Number(details.mileage) >= minimumMileage && Number(details.mileage) <= 1000000;
  const missingBorzModel = borz && gate?.mode === 'lookup' && !gate.result.vehicle.model;
  const hasModel = !missingBorzModel || details.makeModel.trim().toLowerCase() !== gate.result.vehicle.make?.trim().toLowerCase();
  const carDetailsReady = hasCurrentCar && hasModel && Boolean(details.makeModel.trim()) && mileageValid && !serverMileageError;
  const lookupMot = hasCurrentCar && gate?.mode === 'lookup' ? gate.result.mot : null;
  const mileageEstimated = exchangeMileageIsEstimated(answers);
  const generatedMessage = targetReady ? buildPartExchangeMessage(details, selectedVehicle, settings.identity.name, { mileageEstimated, mot: lookupMot }) : '';
  const message = messageDraft.edited ? messageDraft.text : generatedMessage;
  const messageNeedsRefresh = messageDraft.edited && messageDraft.source !== generatedMessage;
  const phoneHref = getPhoneHref(settings);
  const ready = carDetailsReady && targetReady && Boolean(message.trim()) && message.length <= 2000 && !messageNeedsRefresh;

  useEffect(() => {
    skipDraftSave.current = true; submitting.current = false; mutation.reset();
    const draft = readOnly ? null : readPartExchangeDraft(draftKey);
    const enquiry = readOnly ? null : readEnquiryDraft(enquiryDraftKey(vehicle?.id, 'part_exchange')) ?? readEnquiryDraft(enquiryDraftKey(vehicle?.id, 'general'));
    let restored: PartExchangeAnswers = { details: draft?.details ?? { ...emptyDetails, name: enquiry?.customerName ?? '', email: enquiry?.email ?? '', phone: enquiry?.phone ?? '', registration: enquiry?.hasPartExchange ? enquiry.exchange.registration : '', mileage: enquiry?.hasPartExchange ? enquiry.exchange.mileage : '', conditionNotes: enquiry?.hasPartExchange ? enquiry.exchange.notes : '' }, autofill: draft?.autofill };
    if (homepageSeed.current?.key !== draftKey) homepageSeed.current = null;
    let seed = !vehicle?.id && homepageSeed.current?.key === draftKey ? homepageSeed.current : null;
    if (!readOnly && !vehicle?.id && !seed) {
      const carried = readHomepagePartExchangeRegistration();
      if (carried && isUKNumberPlate(carried)) {
        seed = { key: draftKey, registration: carried, result: readHomepagePartExchangeLookup(carried) };
        homepageSeed.current = seed;
        clearHomepagePartExchangeLookup();
      }
    }
    const plateFromForm = normaliseExchangeRegistration(initialRegistration ?? '');
    if (plateFromForm) {
      seed = { key: draftKey, registration: plateFromForm.length <= 10 ? plateFromForm : '', result: null };
    }
    const changedCar = Boolean(seed && normaliseExchangeRegistration(restored.details.registration) !== seed.registration);
    if (seed) restored = updatePartExchangeAnswer(restored, 'registration', seed.registration);
    if (seed?.result) restored = applyPartExchangeMotDetails(restored, seed.result);
    setAnswers(restored);
    const restoredPlate = normaliseExchangeRegistration(restored.details.registration);
    const manual = new URLSearchParams(window.location.search).get('manual') === 'true' && isUKNumberPlate(restoredPlate);
    setGate(seed?.result ? { registration: restoredPlate, mode: 'lookup', result: seed.result } : manual ? { registration: restoredPlate, mode: 'manual' } : null);
    const restoredTarget = draft ? draft.vehicleId || null : vehicle?.id ?? null;
    setVehicleId(initialRegistration !== undefined && vehicle ? vehicle.id : restoredTarget);
    setMessageDraft(changedCar ? emptyMessage : draft?.message ?? emptyMessage);
    setLookupNotice(plateFromForm && !isUKNumberPlate(plateFromForm) ? 'Enter your complete UK registration to find your car.' : ''); setNameError('');
    vehicleTouched.current = Boolean(draft); setDraftRestored(Boolean(draft) && !seed);
    setReviewed(false); setStep(0); setFurthestStep(0);
  }, [draftKey, initialRegistration, readOnly]);
  useEffect(() => {
    if (readOnly) return;
    if (skipDraftSave.current) { skipDraftSave.current = false; return; }
    if (mutation.isSuccess) { discardPartExchangeDraft(draftKey); return; }
    if (Object.values(details).some(value => value.trim())) savePartExchangeDraft(draftKey, { details, vehicleId, delivery: 'website', autofill, message: { ...messageDraft, text: message } });
    else discardPartExchangeDraft(draftKey);
  }, [draftKey, details, vehicleId, autofill, messageDraft, message, mutation.isSuccess, readOnly]);
  useEffect(() => { if (!vehicleTouched.current && vehicle?.id) setVehicleId(vehicle.id); }, [vehicle?.id]);
  useEffect(() => { if (hasMounted.current) heading.current?.focus(); hasMounted.current = true; }, [step, mutation.isSuccess]);
  useEffect(() => { setReviewed(false); }, [generatedMessage]);


  const arrivalLookupStarted = useRef(false);
  useEffect(() => {
    if (!findOnArrival || readOnly || arrivalLookupStarted.current || !isUKNumberPlate(registration) ||
        registration !== normaliseExchangeRegistration(initialRegistration ?? '')) return;
    const timer = window.setTimeout(() => {
      if (lookupButton.current && !lookupButton.current.disabled) {
        arrivalLookupStarted.current = true;
        lookupButton.current.click();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [findOnArrival, readOnly, registration, initialRegistration]);

  const update = (key: keyof PartExchangeDetails, value: string) => {
    if (key === 'registration' && normaliseExchangeRegistration(value) !== registration) { homepageSeed.current = null; setGate(null); setStep(0); setFurthestStep(0); setLookupNotice(''); }
    if (key === "registration" || key === "mileage") setServerMileageError("");
    if (key === 'name') setNameError('');
    setAnswers(current => updatePartExchangeAnswer(current, key, value)); setReviewed(false);
  };
  const discardDraft = () => {
    homepageSeed.current = null; clearHomepagePartExchangeLookup();
    discardPartExchangeDraft(draftKey); setAnswers({ details: { ...emptyDetails } }); setGate(null); vehicleTouched.current = false; setVehicleId(vehicle?.id ?? null); setMessageDraft(emptyMessage);
    setDraftRestored(false); setReviewed(false); setStep(0); setFurthestStep(0); setLookupNotice(''); setNameError(''); mutation.reset();
  };
  const foundCar = (result: PartExchangeMotDetailsResult) => {
    if (activePlate.current !== result.registration) return;
    setAnswers(current => {
      const next = applyPartExchangeMotDetails(current, result);
      if (borz && !result.vehicle.model) return next;
      return { ...next, details: { ...next.details, makeModel: dvsaVehicleName(result.vehicle) } };
    });
    setGate({ registration: result.registration, mode: 'lookup', result }); setLookupNotice(''); setReviewed(false);
  };
  const manualEntry = () => {
    if (!isUKNumberPlate(registration)) { setLookupNotice('Enter your complete UK registration before continuing manually.'); return; }
    setGate({ registration, mode: 'manual' }); setLookupNotice(''); setReviewed(false);
  };
  const canVisitStep = (index: number) => index === 0 || (index <= furthestStep && carDetailsReady);

  function chooseTarget(nextVehicleId: string | null) {
    vehicleTouched.current = true;
    setVehicleId(nextVehicleId);
    setPickerOpen(false);
    setReviewed(false);


  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!available || mutation.isPending || submitting.current) return;
    if (!hasCurrentCar) { if (!isUKNumberPlate(registration)) setLookupNotice('Enter your complete UK registration to find your car.'); else lookupButton.current?.click(); return; }
    if (!carDetailsReady) return;
    if (step === 0) { setStep(1); setFurthestStep(1); return; }
    const phoneInput = event.currentTarget.elements.namedItem('partExchangePhone') as HTMLInputElement;
    if (!phoneValid(details.phone)) { phoneInput.setCustomValidity('Enter a valid phone number with 7–15 digits.'); phoneInput.reportValidity(); return; }
    if (readOnly || !ready || !reviewed) return;
    const customerName = details.name.trim();
    if (customerName.length < 2) {
      setNameError('Enter your name using at least two characters.');
      nameInput.current?.focus();
      return;
    }
    const condition = details.condition ? details.condition.split(' — ')[0].toLowerCase() as NonNullable<EnquiryInput['partExchange']>['condition'] : null;
    submitting.current = true;
    mutation.mutate({ data: { type: 'part_exchange', vehicleId: selectedVehicle?.id ?? null, customerName, email: details.email.trim() || null, phone: details.phone.replace(/[\s().\-/]/g, ''), preferredContact: 'phone', message: message.trim(), appointmentAt: null, visitorId: getVisitorId(), partExchange: { registration: details.registration.trim().toUpperCase(), mileage: Number(details.mileage), condition } } }, {
      onError: error => {
        const detail = error instanceof HttpApiError ? (error.data as { error?: unknown } | null)?.error : undefined;
        if (typeof detail === 'string' && detail.includes('lower than the last MOT reading')) {
          setServerMileageError(detail);
          setReviewed(false);
          setStep(0);
        }
      },
      onSettled: () => { submitting.current = false; },
    });
  }

  if (mutation.isSuccess) {
    return <div className="space-y-5" data-testid="status-part-exchange-success"><h2 ref={heading} tabIndex={-1} id="enquiry-form-heading" className="font-display text-2xl font-semibold outline-none">Thanks, we’ve got your enquiry</h2><p>We’ll give you a call during opening hours.</p><p>We’ll let you know how to share photos if needed.</p>{phoneHref && <a href={phoneHref} className="text-link min-h-11">Call us</a>}</div>;
  }
  if (!available) return <FeatureUnavailable title="Online part-exchange requests are currently unavailable" loading={features.isLoading} error={features.isError} retry={() => void features.refetch()} />;

  return <form onSubmit={submit} className="part-exchange-form space-y-6" data-testid="form-part-exchange">
    {readOnly && <p role="note">Read-only preview. You can enter details manually and review the request. Live lookups and sending are disabled.</p>}
    {draftRestored && <div className="part-exchange-draft-notice" role="status"><p>{hasCurrentCar ? 'Your unfinished part-exchange answers were restored.' : 'Your unfinished part-exchange enquiry was restored. Find your car again to check its details, or choose manual entry.'}</p><button type="button" className="text-link min-h-11" onClick={discardDraft}>Discard draft</button></div>}
    <fieldset disabled={mutation.isPending} className="min-w-0 space-y-6"><legend className="sr-only">Part-exchange enquiry</legend>
      <nav className="part-exchange-steps" aria-label="Part-exchange steps">{steps.map((label, index) => <button key={label} type="button" disabled={!canVisitStep(index)} aria-current={step === index ? 'step' : undefined} onClick={event => { if (index <= step || event.currentTarget.form?.reportValidity()) setStep(index); }}><span>{index + 1}</span>{label}</button>)}</nav>
      <h2 ref={heading} tabIndex={-1} id="enquiry-form-heading" className="part-exchange-step-heading">
        {step === 1 ? (borz ? 'Review your request' : 'Where can we reach you?') : hasCurrentCar ? 'Check your car details' : 'Find your car'}
      </h2>
      {step === 0 && <div className="part-exchange-current-car">
        <PartExchangeMotDetails
          registration={details.registration}
          borz={borz}
          registrationField={<label className="part-exchange-registration">
            <span className="field-label">Your registration</span>
            {borz ? <span className="plate" data-testid="visual-uk-number-plate">
              <span className="gb" aria-hidden="true">UK</span>
              <input aria-label="Your registration" data-testid="input-part-exchange-registration"
                value={details.registration} placeholder="ENTER REG" maxLength={10} autoCapitalize="characters"
                spellCheck={false} onChange={event => update('registration', event.target.value.toUpperCase())} />
            </span> : <UKNumberPlate value={details.registration} editable size="sm" onChange={value => update('registration', value)}
              testId="visual-uk-number-plate" inputTestId="input-part-exchange-registration" />}
          </label>}
          lookupButtonRef={lookupButton}
          lookupEnabled={!readOnly}
          initialResult={hasCurrentCar && gate?.mode === 'lookup' ? gate.result : undefined}
          onDetails={foundCar}
          onManualEntry={manualEntry}
        />
        {lookupNotice && <p role="alert" className="text-sm">{lookupNotice}</p>}
        {hasCurrentCar && <div className="part-exchange-car-answers">
          {(gate?.mode === 'manual' || missingBorzModel) && <label className="part-exchange-manual-model">
            <span className="field-label">Make and model</span>
            <Input required maxLength={100} value={details.makeModel} onChange={event => update('makeModel', event.target.value)} placeholder="e.g. Ford Focus" data-testid="input-part-exchange-model" />
          </label>}
          <div className="part-exchange-mileage">
            <label className="part-exchange-mileage__field">
              <span className="field-label">Current mileage (miles)</span>
              <Input required type="number" min={minimumMileage} aria-invalid={mileageTooLow || Boolean(serverMileageError) || undefined}
                aria-describedby={mileageTooLow || serverMileageError ? 'px-mileage-error px-mileage-help' : 'px-mileage-help'}
                max={1000000} step={1} inputMode="numeric" value={details.mileage} onChange={event => update('mileage', event.target.value)} data-testid="input-part-exchange-mileage" />
            </label>
            <div id="px-mileage-help" className="part-exchange-mileage__help">
              {mileageEstimated && <strong>Estimated from MOT readings</strong>}
              <p>{mileageEstimated ? 'Check your dashboard and change the estimate if needed.' : 'Enter the reading shown on your dashboard.'}</p>
            </div>
          </div>
          {(mileageTooLow || serverMileageError) && <p id="px-mileage-error" className="part-exchange-mileage-error" role="alert">{serverMileageError || `Enter at least ${minimumMileage.toLocaleString('en-GB')} miles. The current mileage cannot be lower than the last MOT reading.`}</p>}
          <details className="part-exchange-optional"><summary>Tell us a bit more about your car (optional)</summary><div className="space-y-4">
            <label className="block"><span className="field-label">Overall condition</span><NativeSelect value={details.condition} onChange={event => update('condition', event.target.value)}><option value="">Choose the closest description</option><option>Excellent — very little wear</option><option>Good — normal wear for its age</option><option>Fair — marks or some work needed</option><option>Poor — significant work needed</option></NativeSelect></label>
            <label className="block"><span className="field-label">How many keys do you have?</span><NativeSelect value={details.keys} onChange={event => update('keys', event.target.value)}><option value="">Select key count</option>{['0 keys', '1 key', '2 keys', '3 or more keys', 'Not sure'].map(value => <option key={value}>{value}</option>)}</NativeSelect></label>
            <label className="block"><span className="field-label">Do you have the V5C logbook?</span><NativeSelect value={details.v5} onChange={event => update('v5', event.target.value)}><option value="">Select an answer</option>{['Yes', 'No', 'Replacement requested', 'Not sure'].map(value => <option key={value}>{value}</option>)}</NativeSelect></label>
            <label className="block"><span className="field-label">Service history</span><NativeSelect value={details.serviceHistory} onChange={event => update('serviceHistory', event.target.value)}><option value="">Select an answer</option>{['Full history', 'Partial history', 'No service records', 'Not sure'].map(value => <option key={value}>{value}</option>)}</NativeSelect></label>
            <label className="block"><span className="field-label">Anything else about your car? (optional)</span><Textarea rows={3} maxLength={700} value={details.conditionNotes} onChange={event => update('conditionNotes', event.target.value)} placeholder="Condition, damage, faults or outstanding finance." /></label>
          </div></details>
        </div>}
      </div>}
      {hasCurrentCar && step === 1 && <div className="space-y-5">
        <fieldset className="part-exchange-contact"><legend className="sr-only">Your contact details</legend>
          <div>
            <label className="block"><span className="field-label">Your name</span><Input ref={nameInput} required minLength={2} maxLength={120} value={details.name} autoComplete="name" aria-invalid={Boolean(nameError) || undefined} aria-describedby={nameError ? 'px-name-error' : undefined} onChange={event => update('name', event.target.value)} data-testid="input-customer-name" /></label>
            {nameError && <span id="px-name-error" role="alert" className="mt-2 block text-sm text-destructive">{nameError}</span>}
          </div>
          <label className="block"><span className="field-label">Contact number</span><Input name="partExchangePhone" required type="tel" inputMode="tel" maxLength={25} value={details.phone} autoComplete="tel" onChange={event => { event.target.setCustomValidity(''); update('phone', event.target.value); }} data-testid="input-customer-phone" /></label>
          <label className="block"><span className="field-label">Email address (optional)</span><Input type="email" maxLength={254} value={details.email} autoComplete="email" onChange={event => update('email', event.target.value)} data-testid="input-customer-email" /></label>
        </fieldset>
        <div className="part-exchange-review-vehicles">
        <div className="part-exchange-review-car"><h3>Your part exchange</h3><strong>{details.makeModel} ({details.registration.toUpperCase()})</strong><p>{mileageEstimated ? 'Estimated mileage' : 'Current mileage'}: {Number(details.mileage).toLocaleString('en-GB')} miles</p>{partExchangeMotSummary(lookupMot) && <p>{partExchangeMotSummary(lookupMot)}</p>}</div>
          <div className="space-y-2">
            {selectedVehicle && <p className="field-label">Car you’re interested in</p>}
        {selectedVehicle && <div className="part-exchange-selected-car" data-testid="card-part-exchange-target-vehicle">
          {getThumbnailUrl(selectedVehicle) && <img src={getThumbnailUrl(selectedVehicle)} alt="" referrerPolicy="no-referrer" />}
          <div><h3 className="font-display text-xl font-semibold">{vehicleDisplayTitle(selectedVehicle)}</h3>
            {customerRegistrationDetails(selectedVehicle) && <p className="mt-1 text-sm text-muted-foreground">{customerRegistrationDetails(selectedVehicle)}</p>}
            {selectedVehicle.price != null && <p className="mt-1 font-semibold">{formatPrice(selectedVehicle.price, selectedVehicle.currency)}</p>}
          </div>
        </div>}
            {!targetReady && <p role="alert">That car is no longer available. Choose another or continue without it.</p>}
            <div className="part-exchange-target-options">
              {currentCars.length > 0 && <Button ref={pickerTrigger} type="button" variant="outline" aria-haspopup="dialog" onClick={() => setPickerOpen(true)}>
                <Search aria-hidden="true" />{selectedVehicle ? 'Change car' : 'Add a car (optional)'}
              </Button>}
              {vehicleId && <Button type="button" variant="ghost" onClick={() => chooseTarget(null)}>Remove car</Button>}
            </div>
          </div>
        </div>
        <EnquiryCarPicker open={pickerOpen} onOpenChange={setPickerOpen} cars={currentCars} currentId={selectedVehicle?.id} onSelect={car => chooseTarget(car.id)} purpose="part-exchange" returnFocus={pickerTrigger} />
        <PrivacyNoticeLink url={settings.legal?.privacyUrl} />
        <label className="block"><span className="field-label">Your message</span><Textarea required rows={5} maxLength={2000} value={message} onChange={event => { setMessageDraft({ text: event.target.value, source: generatedMessage, edited: true }); setReviewed(false); }} data-testid="part-exchange-message-preview" /></label>
        {messageNeedsRefresh && <div className="part-exchange-message-update" role="status"><p>Your car details or selected vehicle changed. Your edited message has been kept. Update it with the latest details, or confirm you want to keep your wording before sending.</p><button type="button" onClick={() => { setMessageDraft(emptyMessage); setReviewed(false); }}>Update message with latest details</button><button type="button" onClick={() => { setMessageDraft(current => ({ ...current, source: generatedMessage })); setReviewed(false); }}>Keep my wording</button></div>}
        {message.length > 2000 && <p role="alert">Shorten your message by {message.length - 2000} characters before sending.</p>}
        <label className="part-exchange-review-confirm"><input type="checkbox" required checked={reviewed} onChange={event => setReviewed(event.target.checked)} />I’ve checked the details and message and want to share them with {settings.identity.name}.</label>
        <p className="text-xs text-muted-foreground">We’ll call during opening hours to talk through what your car could be worth. Any offer depends on seeing your car.</p>
        {mutation.isError && <p role="alert">We couldn’t confirm receipt. Your answers are still here. Please contact the showroom before sending again so we can check whether your enquiry arrived.</p>}
      </div>}
      {hasCurrentCar && <div className="part-exchange-actions">{step > 0 && <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back</Button>}<Button type="submit" className={borz ? 'btn' : undefined} disabled={mutation.isPending || !carDetailsReady || (step === 1 && (!ready || readOnly))} data-testid="button-part-exchange-continue">{step === 1 ? <><MessageSquare className="h-4 w-4" aria-hidden="true" />{mutation.isPending ? 'Sending details…' : borz ? 'Send valuation request' : 'Ask for a part-exchange quote'}</> : <>Continue<ArrowRight className="h-4 w-4" aria-hidden="true" /></>}</Button></div>}
    </fieldset>
    {hasCurrentCar && !readOnly && <p className="part-exchange-draft-help">Unsent answers are kept in this browser tab for 30 minutes.</p>}
  </form>;
}
