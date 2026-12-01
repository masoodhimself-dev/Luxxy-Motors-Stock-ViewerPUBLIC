import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Car } from '@/lib/stock-context';
import { defaultBookingSettings } from '@/lib/test-drive-dates';
import { TestDriveBooking } from './test-drive-booking';

const state = vi.hoisted(() => ({ failed: false, empty: false, fetching: false, pending: false, success: false, daysAhead: 3, partExchangeEnabled: true, mutate: vi.fn(), reset: vi.fn(), nextAvailability: vi.fn() }));
vi.mock('@workspace/api-client-react', () => ({
  useCreateEnquiry: () => ({ isPending: state.pending, isSuccess: state.success, isError: false, mutate: state.mutate, reset: state.reset,
    data: { appointmentStatus: 'confirmed', appointmentAt: '2026-10-17T09:00:00.000Z', appointmentDurationMinutes: 30, customerNotificationStatus: 'pending', managePath: '/viewing/fictional-booking' },
  }),
  getEnquiryAvailability: (...args: unknown[]) => state.nextAvailability(...args),
  getGetEnquiryAvailabilityQueryKey: (params: unknown) => [params],
  useGetEnquiryAvailability: ({ date }: { date: string }) => ({
    isLoading: false, isFetching: state.fetching, isError: state.failed,
    data: { slots: state.empty ? [] : [{ available: true, label: '10:00 am', startAt: `${date}T09:00:00.000Z` }] },
    refetch: vi.fn(),
  }),
}));
vi.mock('@/lib/dealer-settings-context', () => ({ useDealerSettings: () => ({
  settings: {
    partExchange: { enabled: state.partExchangeEnabled }, identity: { name: 'Test Motors' }, address: {}, contact: { phone: '07700900123', whatsapp: '447700900123' }, hours: [],
    testDriveBooking: { ...defaultBookingSettings, daysAhead: state.daysAhead, weeklyHours: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, open: '09:00', close: '18:00' })) },
  },
  isLoading: false, isError: false,
}) }));

const car = { id: 'booking-car', title: 'Ford Fiesta', make: 'Ford', model: 'Fiesta', price: 6500, year: 2020, images: [], inventoryStatus: 'available' } as unknown as Car;
const booking = () => <TestDriveBooking vehicle={car} stockCars={[car]} />;
beforeEach(() => {
  state.failed = false;
  state.empty = false;
  state.fetching = false;
  state.pending = false;
  state.success = false;
  state.daysAhead = 3;
  state.partExchangeEnabled = true;
  state.mutate.mockClear();
  state.nextAvailability.mockReset().mockResolvedValue({ slots: [{ available: true }] });
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/enquire?type=viewing&vehicleId=booking-car');
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-16T08:00:00Z'));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('searches beyond the first booking results and puts the next step beside the chosen car', () => {
  const cars = Array.from({ length: 6 }, (_, index) => ({ ...car, id: `car-${index}`, title: `Ford Fiesta ${index}` }));
  render(<TestDriveBooking stockCars={cars} />);
  const chooser = screen.getByTestId('viewing-vehicle-required');
  expect(within(chooser).getAllByRole('radio')).toHaveLength(4);
  expect(within(chooser).queryByRole('link', { name: 'Choose date and time' })).not.toBeInTheDocument();
  fireEvent.change(within(chooser).getByRole('searchbox', { name: 'Find a car' }), { target: { value: 'fiesta 5 ford' } });
  const choice = within(chooser).getByRole('radio', { name: 'Select Ford Fiesta 5' });
  expect(within(chooser).getAllByRole('radio')).toHaveLength(1);
  fireEvent.click(choice);
  expect(within(choice.closest('.booking-car-option') as HTMLElement).getByRole('link', { name: 'Choose date and time' }))
    .toHaveAttribute('href', '/enquire?type=viewing&vehicleId=car-5');
});

it('sends the reviewed booking once, waits for the response and shows the saved appointment without claiming an unsent email', () => {
  const view = render(booking());
  fireEvent.click(screen.getByTestId('button-viewing-date-2026-10-17'));
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: '  Fictional Buyer  ' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '+44 (7700) 900-123' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'fictional@example.test' } });
  fireEvent.change(screen.getByTestId('textarea-enquiry-message'), { target: { value: '  Please allow time to check the boot.  ' } });
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(state.mutate).not.toHaveBeenCalled();
  expect(screen.getByTestId('booking-review')).toHaveTextContent('Fictional Buyer');
  fireEvent.click(screen.getByTestId('button-submit-enquiry'));
  fireEvent.click(screen.getByTestId('button-submit-enquiry'));
  expect(state.mutate).toHaveBeenCalledTimes(1);
  expect(state.mutate).toHaveBeenCalledWith({ data: expect.objectContaining({
    vehicleId: 'booking-car', type: 'viewing', appointmentAt: '2026-10-17T09:00:00.000Z',
    customerName: 'Fictional Buyer', phone: '+447700900123', email: 'fictional@example.test',
    preferredContact: 'email', message: 'Please allow time to check the boot.', partExchange: null,
  }) }, expect.anything());
  state.pending = true;
  view.rerender(booking());
  expect(screen.getByTestId('button-submit-enquiry')).toBeDisabled();
  expect(screen.getByTestId('button-submit-enquiry')).toHaveTextContent('Sending your booking');
  expect(screen.queryByTestId('status-enquiry-success')).not.toBeInTheDocument();
  expect(window.sessionStorage.getItem('luxxy.enquiry-draft.viewing:booking-car')).not.toBeNull();
  const callbacks = state.mutate.mock.calls[0][1] as { onSuccess: () => void; onSettled: () => void };
  act(() => { state.pending = false; state.success = true; callbacks.onSuccess(); callbacks.onSettled(); });
  view.rerender(booking());
  const confirmation = screen.getByTestId('status-enquiry-success');
  expect(within(confirmation).getByRole('heading', { name: 'Your test drive is booked' })).toBeInTheDocument();
  expect(confirmation).toHaveTextContent('Ford Fiesta');
  expect(confirmation).toHaveTextContent('17 October');
  expect(confirmation).toHaveTextContent('30 minutes');
  expect(confirmation).not.toHaveTextContent(/\b(?:UK|London) time\b/i);
  expect(confirmation).toHaveTextContent('Your booking details are saved here');
  expect(confirmation).not.toHaveTextContent('Confirmation email sent');
  expect(within(confirmation).getByRole('link', { name: 'Manage test drive' })).toHaveAttribute('href', '/viewing/fictional-booking');
  expect(window.sessionStorage.getItem('luxxy.enquiry-draft.viewing:booking-car')).toBeNull();
});

it('formats quick dates in London even when the visitor is in a different timezone', () => {
  const original = Intl.DateTimeFormat;
  const dateFormat = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (locale, options) {
    // Reproduce a visitor in UTC+14 without changing the test process timezone.
    return new original(locale, { timeZone: 'Pacific/Kiritimati', ...options });
  });
  const { container } = render(booking());
  const tomorrow = screen.getByTestId('button-viewing-date-2026-10-17');
  expect(tomorrow).toHaveTextContent('17 Oct');
  expect(tomorrow).not.toHaveTextContent('18 Oct');
  const later = screen.getByTestId('button-viewing-date-2026-10-18');
  expect(later).toHaveTextContent('Sun');
  expect(later).toHaveTextContent('18 Oct');
  expect(dateFormat).toHaveBeenCalled();
  expect(container).toHaveTextContent('30-minute appointments');
  expect(container).not.toHaveTextContent(/\b(?:UK|London) time\b/i);
});

it('refreshes available days when an open booking page crosses London midnight', () => {
  vi.setSystemTime(new Date('2026-10-16T22:59:30Z'));
  render(booking());
  expect(screen.getByTestId('button-viewing-date-2026-10-16')).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(screen.queryByTestId('button-viewing-date-2026-10-16')).not.toBeInTheDocument();
  expect(screen.getByTestId('button-viewing-date-2026-10-17')).toHaveAttribute('aria-pressed', 'true');
});

it('does not continue with cached slots after an availability check fails', () => {
  const view = render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  expect(screen.getByTestId('button-continue-to-details')).toBeEnabled();
  state.failed = true;
  view.rerender(booking());
  expect(screen.getByTestId('button-continue-to-details')).toBeDisabled();
  expect(screen.getByTestId('status-availability-error')).toBeInTheDocument();
});

it('keeps customer details and blocks confirmation when a recheck fails on review', () => {
  const view = render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Fictional Customer' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '07700900123' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'fictional@example.test' } });
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.getByTestId('button-submit-enquiry')).toBeEnabled();
  state.failed = true;
  view.rerender(booking());
  expect(screen.getByTestId('button-submit-enquiry')).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t recheck this time');
  expect(screen.getByTestId('booking-review')).toHaveTextContent('Fictional Customer');
  fireEvent.click(screen.getByTestId('button-submit-enquiry'));
  expect(state.mutate).not.toHaveBeenCalled();
});

it('stops on the details step when a selected slot disappears and offers a direct way to choose again', () => {
  const view = render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Fictional Customer' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '07700900123' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'fictional@example.test' } });
  state.empty = true;
  view.rerender(booking());
  expect(screen.getByTestId('button-review-booking')).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent('That time is no longer available');
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.queryByTestId('booking-review')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Choose another time' }));
  expect(screen.getByRole('heading', { name: 'Choose a time' })).toBeInTheDocument();
  state.empty = false;
  view.rerender(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  expect(screen.getByTestId('input-customer-name')).toHaveValue('Fictional Customer');
  expect(screen.getByTestId('input-customer-phone')).toHaveValue('07700900123');
  expect(screen.getByTestId('input-customer-email')).toHaveValue('fictional@example.test');
  expect(state.mutate).not.toHaveBeenCalled();
});

it('explains a failed availability recheck before review and keeps the customer on their details', () => {
  const view = render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Fictional Customer' } });
  state.failed = true;
  view.rerender(booking());
  expect(screen.getByTestId('button-review-booking')).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t recheck this time');
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.queryByTestId('booking-review')).not.toBeInTheDocument();
  expect(screen.getByTestId('input-customer-name')).toHaveValue('Fictional Customer');
  fireEvent.click(screen.getByRole('button', { name: 'Check available times' }));
  expect(screen.getByRole('heading', { name: 'Choose a time' })).toBeInTheDocument();
  expect(state.mutate).not.toHaveBeenCalled();
});

it('explains background rechecks on details and review and resumes once the check finishes', () => {
  const view = render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Fictional Customer' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '07700900123' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'fictional@example.test' } });
  state.fetching = true;
  view.rerender(booking());
  expect(screen.getByRole('status')).toHaveTextContent('Checking your selected time');
  expect(screen.getByTestId('button-review-booking')).toBeDisabled();
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.queryByTestId('booking-review')).not.toBeInTheDocument();
  state.fetching = false;
  view.rerender(booking());
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.getByTestId('booking-review')).toBeInTheDocument();
  state.fetching = true;
  view.rerender(booking());
  expect(screen.getByRole('status')).toHaveTextContent('Checking your selected time');
  expect(screen.getByTestId('button-submit-enquiry')).toBeDisabled();
  fireEvent.click(screen.getByTestId('button-submit-enquiry'));
  expect(state.mutate).not.toHaveBeenCalled();
  state.fetching = false;
  view.rerender(booking());
  expect(screen.queryByText('Checking your selected time…')).not.toBeInTheDocument();
  expect(screen.getByTestId('button-submit-enquiry')).toBeEnabled();
});

it('keeps practical visit guidance on the first step and a compact car on later steps', () => {
  render(booking());
  expect(screen.getByText('Showroom & visit details')).toBeInTheDocument();
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  expect(screen.getByText('Showroom & visit details')).toBeInTheDocument();
  expect(screen.getByTestId('card-enquiry-vehicle')).toHaveClass('booking-car-compact');
  expect(screen.getByTestId('card-enquiry-vehicle')).toHaveTextContent('Ford Fiesta');
  fireEvent.click(screen.getByRole('button', { name: 'Change time' }));
  expect(screen.getByText('Showroom & visit details')).toBeInTheDocument();
});

it('summarises the chosen time before continuing and clears it when the date changes', () => {
  render(booking());
  const summary = screen.getByTestId('selected-viewing-time');
  expect(summary).toHaveTextContent('Choose a time to continue');
  expect(screen.getByTestId('button-continue-to-details')).toBeDisabled();
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  expect(summary).toHaveTextContent('16 Oct');
  expect(summary).toHaveTextContent('10:00');
  expect(summary).toHaveTextContent('30 minutes');
  expect(screen.getByTestId('button-continue-to-details')).toBeEnabled();
  fireEvent.click(screen.getByTestId('button-viewing-date-2026-10-17'));
  expect(summary).toHaveTextContent('Choose a time to continue');
  expect(summary).not.toHaveTextContent('16 Oct');
  expect(screen.getByTestId('button-continue-to-details')).toBeDisabled();
});

it('keeps neighbouring date buttons in place and offers the other permitted dates in the selector', () => {
  state.daysAhead = 12;
  render(booking());
  const dates = screen.getByTestId('group-viewing-dates');
  const original = within(dates).getAllByRole('button').map(button => button.getAttribute('data-testid'));
  fireEvent.click(screen.getByTestId('button-viewing-date-2026-10-20'));
  expect(within(dates).getAllByRole('button').map(button => button.getAttribute('data-testid'))).toEqual(original);
  const selector = screen.getByTestId('select-viewing-date');
  expect(within(selector).getAllByRole('option')).toHaveLength(9);
  expect(within(selector).getByRole('option', { name: 'More dates' })).toBeDisabled();
  fireEvent.change(selector, { target: { value: '2026-10-26' } });
  expect(screen.getByTestId('button-viewing-date-2026-10-26')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId('button-continue-to-details')).toBeDisabled();
});

it('finds the next date with actual availability and keeps contact available', async () => {
  state.empty = true;
  render(booking());
  expect(screen.getByTestId('button-continue-to-details')).toBeDisabled();
  expect(screen.getByRole('link', { name: 'Call Us' })).toHaveAttribute('href', 'tel:07700900123');
  expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me/447700900123'));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Find next available date' })); });
  expect(state.nextAvailability).toHaveBeenCalledWith({ date: '2026-10-17' }, { signal: expect.any(AbortSignal) });
  expect(screen.getByTestId('button-viewing-date-2026-10-17')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId('button-continue-to-details')).toBeDisabled();
  expect(state.mutate).not.toHaveBeenCalled();
});

it('uses the same plain availability guidance after closing', () => {
  state.empty = true;
  vi.setSystemTime(new Date('2026-10-16T21:00:00Z'));
  render(booking());
  expect(screen.getByTestId('status-availability-empty')).toHaveTextContent('No appointments are available on this date');
  fireEvent.click(screen.getByTestId('button-viewing-date-2026-10-17'));
  expect(screen.getByTestId('status-availability-empty')).toHaveTextContent('No appointments are available on this date');
});


it('adds part exchange once and keeps typed answers when removed and added again', () => {
  render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.click(screen.getByRole('button', { name: 'Add a part exchange (optional)' }));
  expect(screen.queryByRole('checkbox', { name: 'Yes, I have a car to part-exchange' })).not.toBeInTheDocument();
  const registration = screen.getByTestId('enquiry-part-exchange-plate-input');
  fireEvent.change(registration, { target: { value: 'AB12 CDE' } });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Approximate mileage' }), { target: { value: '42000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Remove part exchange' }));
  expect(screen.queryByTestId('enquiry-part-exchange-details')).not.toBeInTheDocument();
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Fictional Buyer' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '07700900123' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'fictional@example.test' } });
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.getByTestId('booking-review')).not.toHaveTextContent('AB12 CDE');
  expect(state.mutate).not.toHaveBeenCalled();
  // The tab-local saved draft retains values, but flags them as excluded.
  const draft = JSON.parse(window.sessionStorage.getItem('luxxy.enquiry-draft.viewing:booking-car')!);
  expect(draft.data.hasPartExchange).toBe(false);
  expect(draft.data.exchange.registration).toBe('AB12 CDE');
  expect(draft.data.exchange.mileage).toBe('42000');
});

it('uses readable compact date options and keeps later choices in one consecutive window', () => {
  state.daysAhead = 30;
  render(booking());
  const select = screen.getByTestId('select-viewing-date');
  expect(within(select).queryByRole('option', { name: 'Fri 16 Oct' })).not.toBeInTheDocument();
  expect(within(select).getByRole('option', { name: 'Wed 21 Oct' })).toBeInTheDocument();
  expect(within(select).getAllByRole('option')).toHaveLength(27);
  fireEvent.change(select, { target: { value: '2026-11-12' } });
  const dateButtons = within(screen.getByTestId('group-viewing-dates')).getAllByRole('button');
  expect(dateButtons.map(button => button.getAttribute('data-testid'))).toEqual([
    'button-viewing-date-2026-11-10', 'button-viewing-date-2026-11-11', 'button-viewing-date-2026-11-12',
    'button-viewing-date-2026-11-13', 'button-viewing-date-2026-11-14',
  ]);
  expect(screen.getByTestId('button-viewing-date-2026-11-12')).toHaveAttribute('aria-pressed', 'true');
  expect(within(screen.getByTestId('group-viewing-slots')).getByRole('button')).toHaveAttribute('data-testid', 'button-viewing-slot-2026-11-12T09:00:00.000Z');
});

it('removes part-exchange inputs, review details and payload when the dealer disables it mid-booking', () => {
  const view = render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.click(screen.getByRole('button', { name: 'Add a part exchange (optional)' }));
  fireEvent.change(screen.getByTestId('enquiry-part-exchange-plate-input'), { target: { value: 'AB12 CDE' } });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Approximate mileage' }), { target: { value: '42000' } });
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Fictional Buyer' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '07700900123' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'fictional@example.test' } });
  state.partExchangeEnabled = false;
  view.rerender(booking());
  expect(screen.queryByTestId('enquiry-part-exchange-details')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add a part exchange (optional)' })).not.toBeInTheDocument();
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.getByTestId('booking-review')).not.toHaveTextContent('AB12 CDE');
  fireEvent.click(screen.getByTestId('button-submit-enquiry'));
  expect(state.mutate.mock.calls[0][0].data.partExchange).toBeNull();
  expect(state.mutate.mock.calls[0][0].data.message).not.toMatch(/AB12|Part exchange/);
});

it.each(['brierfield', 'abaza'])('lets the private %s preview reach review without creating a booking', template => {
  window.history.replaceState({}, '', `/platform/preview/dealer-one/template/${template}/7/enquire?type=viewing`);
  render(booking());
  fireEvent.click(within(screen.getByTestId('group-viewing-slots')).getByRole('button'));
  fireEvent.click(screen.getByTestId('button-continue-to-details'));
  fireEvent.change(screen.getByTestId('input-customer-name'), { target: { value: 'Preview Buyer' } });
  fireEvent.change(screen.getByTestId('input-customer-phone'), { target: { value: '07700900000' } });
  fireEvent.change(screen.getByTestId('input-customer-email'), { target: { value: 'preview@example.test' } });
  fireEvent.submit(screen.getByTestId('button-review-booking').closest('form')!);
  expect(screen.getByTestId('booking-review')).toHaveTextContent('Preview Buyer');
  expect(screen.getByTestId('button-submit-enquiry')).toBeDisabled();
  expect(state.mutate).not.toHaveBeenCalled();
});
