import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { publicSaleWorkspace, SaleWorkspaceError, saleCalendarDate, saleWorkspaceTotals, saleCompletionChecklistItems, type SaleWorkspaceDraft, type SaleWorkspaceRecord } from '@workspace/vehicle-meta';
import { PostgresSaleWorkspaceStore, readSaleWorkspaceAssets, recordStripeReservationDeposit, recordStripeReservationRefund, SaleVehicleConflictError, saleVehiclePaymentBlocked, type SaleWorkspaceDatabase } from './lib/sale-workspace-store';
import { readSaleReviewContext } from './lib/sale-review-context';
const vehicleId = '00000000-0000-4000-8000-000000000001';
const reservationId = '00000000-0000-4000-8000-000000000002';
const draft = (): SaleWorkspaceDraft => ({ id: '', customer: 'Test buyer', email: 'buyer@test.invalid', phone: '', address: '', vehicleId, vehicle: 'A real stock car', registration: 'AB12 CDE', price: '12000', partExchange: false, pxRegistration: '', pxDescription: '', pxValue: '', deposit: '', paymentMethod: '', notes: '', collection: '', preparation: false, documents: false, handover: false });
function fixture(reservationTerms = 'TEST APPROVED RESERVATION') {
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
  let records = new Map<string, SaleWorkspaceRecord>(), numbers: Record<string, number> = {};
  let vehicle = { inventory_status: 'available', source_status: 'live', source_price: 12345, audit_metadata: { sourceFact: 'keep-me', onlineStripeReservationId: undefined as string | undefined } };
  const statements: string[] = [];
  const query = async (q: string, p: any[] = []) => {
    statements.push(q);
    if (q.startsWith('SELECT config')) return { rows: [{ config: { identity: { name: 'Fixture dealer' } } }] };
    if (q.startsWith('SELECT id, coalesce')) return { rows: [{ id: vehicleId, title: 'A real stock car', year: 2020, fuel: 'Petrol', transmission: 'Manual', mileage: 12000 }] };
    if (q.startsWith('SELECT numbers')) return { rows: [{ numbers: clone(numbers) }] };
    if (q.startsWith('SELECT inventory_status')) return { rows: [clone(vehicle)] };
    if (q.startsWith('SELECT id FROM vehicles') && q.includes('onlineStripeReservationId')) return { rows: vehicle.audit_metadata.onlineStripeReservationId ? [{ id: vehicleId }] : [] };
    if (q.startsWith('SELECT vehicle_id, appointment_at')) return { rows: [{ vehicle_id: vehicleId, appointment_at: null }] };
    if (q.startsWith('SELECT stage FROM leads')) return { rows: [{ stage: 'reserved' }] };
    if (q.startsWith('SELECT l.vehicle_id,')) return { rows: [{ vehicle_id: vehicleId, kind: 'online_stripe_reservation', reservation_status: vehicle.audit_metadata.onlineStripeReservationId ? 'awaiting_payment' : 'reserved' }] };
    if (q.startsWith('SELECT id FROM leads')) return { rows: [] };
    if (q.startsWith("SELECT state - 'documentArchives'")) {
      const state = records.get(p[1]);
      if (!state) return { rows: [] };
      const { documentArchives, ...detail } = clone(state);
      return { rows: [{ state: detail }] };
    }
    if (q.startsWith("SELECT state->'documents'")) {
      const state = records.get(p[1]);
      return { rows: state ? [{ documents: clone(state.documents), archive: state.documentArchives?.[p[2]] }] : [] };
    }
    if (q.startsWith("SELECT state->>'id'") && q.includes('sourceReservationId')) {
      return { rows: [...records.values()].filter(s => s.draft.sourceReservationId === p[1]).map(s => ({ id: s.id })) };
    }
    if (q.startsWith("SELECT jsonb_build_object('id', sale.id")) {
      return { rows: [...records.values()].filter(s => s.draft.sourceEnquiryId === p[1]).map(({ id, lifecycle, completedAt, draft, payments }) =>
        ({ state: clone({ id, lifecycle, completedAt, draft, payments }) })) };
    }
    if (q.startsWith('SELECT state -')) return {rows:[...records.values()].map(state=>({state:clone(state),list_ledger_known:true,list_payment_entries:state.payments,list_has_correction_notes:!!state.corrections?.length,list_has_invoice:state.documents.some(document=>document.type==='invoice')}))};
    if (q.startsWith('SELECT state') && q.includes('FROM sale_workspace')) {
      let list = [...records.values()];
      if (q.includes("state->'requests'")) list = list.filter(s => s.requests?.[p[1]]);
      else if (q.includes("state->'providerPayments'")) list = list.filter(s => s.providerPayments?.[p[1]]);
      else if (q.includes('sourceReservationId')) list = list.filter(s => s.draft.sourceReservationId === p[1]);
      else if (q.includes('sourceEnquiryId')) list = list.filter(s => s.draft.sourceEnquiryId === p[1]);
      else if (q.includes('id = $2')) list = list.filter(s => s.id === p[1]);
      return { rows: list.map(state => ({ state: clone(state) })) };
    }
    if (q.startsWith('SELECT id FROM sale_workspace')) return { rows: [...records.values()].filter(s => s.id !== p[1] && s.draft.vehicleId === p[2] && ['reserved', 'sold'].includes(s.lifecycle?.status ?? '')).map(s => ({ id: s.id })) };
    if (q.startsWith('INSERT INTO sale_workspace (')) records.set(p[0], JSON.parse(p[4]));
    if (q.startsWith('UPDATE sale_workspace SET')) records.set(p[1], JSON.parse(p[3]));
    if (q.startsWith('UPDATE sale_workspace_counters')) numbers = JSON.parse(p[1]);
    if (q.startsWith('UPDATE vehicles SET inventory_status')) vehicle = { ...vehicle, inventory_status: p[2], audit_metadata: JSON.parse(p[3]) };
    if (q.startsWith('UPDATE vehicles SET audit_metadata')) vehicle.audit_metadata = { ...vehicle.audit_metadata, ...JSON.parse(p[2]) };
    return { rows: [] };
  };
  const database: SaleWorkspaceDatabase = { query, connect: async () => {
    const before = { records: clone([...records.entries()]), numbers: clone(numbers), vehicle: clone(vehicle) };
    return { query: async (q, p) => { if (q === 'ROLLBACK') { records = new Map(before.records); numbers = before.numbers; vehicle = before.vehicle; } return query(q, p); }, release: () => {} };
  } };
  const store = new PostgresSaleWorkspaceStore('fixture-dealer', async (d, client) => ({ ...await readSaleWorkspaceAssets(d, 'fixture-dealer', client), paperwork: { saleTerms: 'TEST APPROVED TERMS', reservationTerms } }), database);
  const setCheckoutHold = (active: boolean) => {
    vehicle.inventory_status = active ? 'reserved' : 'available';
    vehicle.audit_metadata.onlineStripeReservationId = active ? reservationId : undefined;
  };
  return { database, store, vehicle: () => clone(vehicle), setCheckoutHold, statements, seed: (sale: SaleWorkspaceRecord) => records.set(sale.id, clone(sale)), reviewed:async(sale:SaleWorkspaceRecord)=>{const saved=records.get(sale.id)!;assert.equal(saved.revision,sale.revision,'Fixture reviews must match the persisted revision');const context=await readSaleReviewContext(database,'fixture-dealer',saved);saved.finalReview={id:randomUUID(),checkedAt:new Date().toISOString(),reviewedRevision:saved.revision,contextHash:context.hash,status:'passed',issues:[],summary:'Fixture AI review passed for this exact saved revision'};records.set(saved.id,clone(saved));} };
}

test('a cleared released enquiry can start one new sale without changing its original history', async () => {
  const f = fixture(), enquiryId = randomUUID();
  const customerDraft = { ...draft(), sourceEnquiryId: enquiryId };
  const create = () => f.store.mutate({ draft: customerDraft, requestId: randomUUID(), actor: 'Staff' });
  let first = (await create()).sale;
  await assert.rejects(create(), /already exists/);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  first = (await f.store.mutate({ id: first.id, expectedRevision: first.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'invoice-payment', payment: { amount: '100', method: 'Cash', date, reference: '', kind: 'deposit', status: 'confirmed' } } })).sale;
  await f.reviewed(first);
  first = (await f.store.mutate({ id: first.id, expectedRevision: first.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'issue-invoice', kind: 'deposit', acknowledge: true } })).sale;
  const invoiceId = first.documents.at(-1)!.id, invoiceHash = (await f.store.pdf(first.id, invoiceId)).archive.sha256;
  first = (await f.store.mutate({ id: first.id, expectedRevision: first.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'reverse', paymentId: first.payments[0].id, kind: 'refund', reason: 'Customer changed their mind', date, invoiceOnly: true } })).sale;
  first = (await f.store.mutate({ id: first.id, expectedRevision: first.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'lifecycle', status: 'released' } })).sale;
  const prior = JSON.stringify(await f.store.get(first.id));
  const second = (await create()).sale;
  assert.notEqual(second.id, first.id);
  assert.equal(second.draft.sourceEnquiryId, enquiryId);
  assert.equal(JSON.stringify(await f.store.get(first.id)), prior);
  assert.equal((await f.store.pdf(first.id, invoiceId)).archive.sha256, invoiceHash);
  await assert.rejects(create(), /already exists/);
  assert.equal(f.vehicle().inventory_status, 'available');
});

test('earlier released sales with funds, pending payments or a linked reservation still block enquiry reuse', async () => {
  for (const condition of ['funds', 'pending', 'linked-reservation', 'missing-ledger'] as const) {
    const f = fixture(), enquiryId = randomUUID();
    const original = (await f.store.mutate({ draft: { ...draft(), sourceEnquiryId: enquiryId }, requestId: randomUUID(), actor: 'Staff' })).sale;
    original.lifecycle = { status: 'released', vehicleId, changedAt: new Date().toISOString() };
    if (condition === 'linked-reservation') original.draft.sourceReservationId = reservationId;
    if (condition === 'missing-ledger') delete (original as Partial<SaleWorkspaceRecord>).payments;
    if (condition === 'funds' || condition === 'pending') original.payments = [{ id: randomUUID(), amount: '10.00', amountPence: 1000, signedAmountPence: 1000, method: 'Cash', date: '2026-10-01', reference: '', kind: 'deposit', status: condition === 'funds' ? 'confirmed' : 'pending', recordedBy: 'Staff', recordedAt: new Date().toISOString() }];
    f.seed(original);
    await assert.rejects(f.store.mutate({ draft: { ...draft(), sourceEnquiryId: enquiryId }, requestId: randomUUID(), actor: 'Staff' }), /already exists/);
  }
});

test('production availability mutations reject a competing buyer and preserve Grok source data', async () => {
  const f = fixture();
  const a = (await f.store.mutate({ draft: draft(), requestId: randomUUID(), actor: 'Staff A' })).sale;
  const b = (await f.store.mutate({ draft: { ...draft(), customer: 'Other buyer' }, requestId: randomUUID(), actor: 'Staff B' })).sale;
  const reserved = await f.store.mutate({ id: a.id, expectedRevision: a.revision, requestId: randomUUID(), actor: 'Staff A', command: { action: 'lifecycle', status: 'reserved' } });
  assert.equal(f.vehicle().inventory_status, 'reserved'); assert.equal(f.vehicle().source_price, 12345); assert.equal(f.vehicle().audit_metadata.sourceFact, 'keep-me');
  await assert.rejects(f.store.mutate({ id: b.id, expectedRevision: b.revision, requestId: randomUUID(), actor: 'Staff B', command: { action: 'lifecycle', status: 'reserved' } }), (e: unknown) => e instanceof SaleWorkspaceError && e.status === 409);
  assert.equal((await f.store.get(b.id)).revision, 1);
  const checked = await f.store.mutate({ id: a.id, expectedRevision: reserved.sale.revision, requestId: randomUUID(), actor: 'Staff A', command: { action: 'checklists', completion: Object.fromEntries(saleCompletionChecklistItems.map(item => [item.id, 'checked'])) } });
  await f.reviewed(checked.sale);
  await assert.rejects(f.store.mutate({ id: a.id, expectedRevision: checked.sale.revision, requestId: randomUUID(), actor: 'Staff A', command: { action: 'handover', recipient: 'Buyer', acknowledgeOutstanding: true } }), /mark this sale sold/i);
  assert.equal(f.vehicle().inventory_status, 'reserved');
  const invoiced = await f.store.mutate({ id: a.id, expectedRevision: checked.sale.revision, requestId: randomUUID(), actor: 'Staff A', command: { action: 'issue-invoice', kind: 'full', acknowledge: true } });
  const sold = await f.store.mutate({ id: a.id, expectedRevision: invoiced.sale.revision, requestId: randomUUID(), actor: 'Staff A', command: { action: 'finish-invoice-sale', acknowledge: true, acknowledgeOutstanding: true } });
  const handedOver = await f.store.mutate({ id: a.id, expectedRevision: sold.sale.revision, requestId: randomUUID(), actor: 'Staff A', command: { action: 'handover', recipient: 'Buyer', acknowledgeOutstanding: true } });
  assert.deepEqual(handedOver.sale.lifecycle, sold.sale.lifecycle);
  assert.equal(f.vehicle().inventory_status, 'sold'); assert.equal(f.vehicle().source_status, 'live'); assert.equal(f.vehicle().source_price, 12345);
  assert.equal((await f.store.get(a.id)).lifecycle?.status, 'sold');
  assert.ok(f.statements.some(q => q.includes('pg_advisory_xact_lock'))); assert.ok(f.statements.some(q => q.includes('FROM vehicles') && q.includes('FOR UPDATE')));
});

test('first part payment reserves stock and a competing sale can only reconcile received money for refund', async () => {
  const f = fixture();
  const create = async (customer: string) => (await f.store.mutate({ draft: { ...draft(), customer }, requestId: randomUUID(), actor: 'Staff' })).sale;
  const a = await create('First customer'), b = await create('Second customer');
  const change = (sale: SaleWorkspaceRecord, command: NonNullable<Parameters<typeof f.store.mutate>[0]['command']>, requestId = randomUUID()) =>
    f.store.mutate({ id: sale.id, expectedRevision: sale.revision, command, requestId, actor: 'Accounts' });
  const payment = { amount:'400', kind:'part-payment', method:'Bank transfer', reference:'Checked funds', status:'confirmed', date:saleCalendarDate() } as const;
  const reserved = await change(a, { action:'invoice-payment', payment });
  assert.equal(reserved.sale.lifecycle?.status, 'reserved');
  assert.equal(f.vehicle().inventory_status, 'reserved');
  assert.equal(await saleVehiclePaymentBlocked('fixture-dealer', b, f.database), true);
  assert.equal(await saleVehiclePaymentBlocked('fixture-dealer', reserved.sale, f.database), false);
  await assert.rejects(change(b, { action:'invoice-payment', payment }), SaleVehicleConflictError);
  await assert.rejects(change(b, { action:'issue-invoice', kind:'full', acknowledge:true }), SaleVehicleConflictError);
  assert.equal((await f.store.get(b.id)).revision, b.revision);
  assert.equal((await f.store.get(b.id)).payments.length, 0);
  const reconciliation = { action:'invoice-payment', payment, stockConflictReconciliation: { reason:'Transfer confirmed in bank', acknowledge:true } } as const;
  await assert.rejects(change(reserved.sale, reconciliation), /stock conflict has changed/i);
  const requestId = randomUUID();
  const { sale } = await change(b, reconciliation, requestId);
  assert.equal(sale.payments[0].stockConflictReconciliation, true);
  assert.equal(sale.payments[0].receiptId, undefined);
  assert.equal(sale.documents.length, 0);
  assert.equal(sale.lifecycle, undefined);
  assert.ok(sale.events.some(event => event.type === 'payment-conflict-reconciled' && event.actor === 'Accounts'));
  assert.equal((await change(b, reconciliation, requestId)).replayed, true);
  await assert.rejects(change(sale, { action:'issue-invoice', kind:'full', acknowledge:true }), /refund or correct/i);
  const refunded = await change(sale, { action:'reverse', paymentId:sale.payments[0].id, amount:'400', date:payment.date, reason:'Refund confirmed' });
  assert.equal(saleWorkspaceTotals(refunded.sale.draft, refunded.sale.payments).confirmedPaid, 0);
  assert.equal(f.vehicle().inventory_status, 'reserved');
  assert.equal((await f.store.get(a.id)).revision, reserved.sale.revision);
});

test('staff sale detail exposes stock action blocks and provider presence without private identifiers', async () => {
  const f = fixture();
  const create = async (customer: string) => (await f.store.mutate({ draft: { ...draft(), customer }, requestId: randomUUID(), actor: 'Staff' })).sale;
  const owner = await create('First customer'), other = await create('Other customer');
  const get = (id: string) => f.store.get(id, { includeStockActionBlock: true });
  assert.equal((await get(owner.id)).stockActionBlock, undefined);
  f.setCheckoutHold(true);
  const held = await get(other.id);
  assert.equal(held.stockActionBlock, 'online-checkout');
  assert.doesNotMatch(JSON.stringify(held), new RegExp(reservationId));
  assert.equal((await f.store.get(other.id)).stockActionBlock, undefined);
  f.setCheckoutHold(false);
  const reserved = (await f.store.mutate({ id: owner.id, expectedRevision: owner.revision, requestId: randomUUID(), actor:'Staff', command:{ action:'lifecycle', status:'reserved' } })).sale;
  assert.equal((await get(owner.id)).stockActionBlock, undefined);
  const conflict = await get(other.id);
  assert.equal(conflict.stockActionBlock, 'another-sale');
  assert.doesNotMatch(JSON.stringify(conflict), /First customer/);
  assert.equal(publicSaleWorkspace(conflict).stockActionBlock, undefined);
  f.seed({ ...other, lifecycle: { status: 'released', vehicleId, changedAt: new Date().toISOString() } });
  f.statements.length = 0;
  assert.equal((await get(other.id)).stockActionBlock, undefined);
  assert.equal(f.statements.some(statement => statement.includes('FROM vehicles')), false);
  f.seed({ ...reserved, providerPayments: { pi_fixture: { paymentId: 'private-payment', eventId: 'evt_fixture' } } });
  const managed = await get(reserved.id);
  assert.equal(managed.hasProviderPayments, true);
  assert.equal(managed.providerPayments, undefined);
  assert.equal(publicSaleWorkspace(managed).hasProviderPayments, undefined);
  const updated = await f.store.mutate({ id: reserved.id, expectedRevision: reserved.revision, requestId: randomUUID(), actor:'Staff', command:{ action:'team', ownerId:null, note:'Fixture note' } });
  assert.equal(updated.sale.hasProviderPayments, true);
  assert.equal(updated.sale.providerPayments, undefined);
  assert.doesNotMatch(JSON.stringify(updated.sale), /pi_fixture|evt_fixture|private-payment/);
});

test('a pending checkout protects its vehicle and prevents manual payment or linked sale writes', async () => {
  const f = fixture();
  const sale = (await f.store.mutate({ draft: draft(), requestId: randomUUID(), actor: 'Staff' })).sale;
  f.setCheckoutHold(true);
  await assert.rejects(f.store.mutate({ draft: { ...draft(), sourceReservationId: reservationId }, requestId: randomUUID(), actor: 'Staff' }), /held while a customer completes online payment/);
  const mutation = { id: sale.id, expectedRevision: sale.revision, actor: 'Staff' };
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  await assert.rejects(f.store.mutate({ ...mutation, requestId: randomUUID(), command: { action: 'payment', payment: { amount: '99', method: 'Cash', date, reference: '', kind: 'deposit', status: 'confirmed' } } }), /held while a customer completes online payment/);
  await assert.rejects(f.store.mutate({ ...mutation, requestId: randomUUID(), command: { action: 'lifecycle', status: 'reserved' } }), /held while a customer completes online payment/);
  assert.equal(f.vehicle().audit_metadata.onlineStripeReservationId, reservationId);
  assert.deepEqual((await f.store.get(sale.id)).payments, []);
  f.setCheckoutHold(false);
  const reserved = await f.store.mutate({ ...mutation, requestId: randomUUID(), command: { action: 'lifecycle', status: 'reserved' } });
  assert.equal(reserved.sale.lifecycle?.status, 'reserved');
});

test('verified Stripe deposits and cumulative refunds issue one receipt per effective change', async () => {
  const f = fixture(); const client = await f.database.connect();
  try {
    const input = { dealerId: 'fixture-dealer', reservationId, vehicleId, customerName: 'Stripe buyer', email: 'stripe@test.invalid', phone: '', vehicleTitle: 'A real stock car', expectedPricePence: 1200000, amountPence: 50000, currency: 'gbp', paymentIntentId: 'pi_fixtureOne', eventId: 'evt_fixtureOne' };
    const first = await recordStripeReservationDeposit(input, client); const snapshot = JSON.stringify(first.documents[0]);
    const repeat = await recordStripeReservationDeposit({ ...input, eventId: 'evt_retry' }, client);
    assert.equal(repeat.id, first.id); assert.equal(repeat.payments.length, 1); assert.equal(repeat.documents.length, 1);
    await assert.rejects(recordStripeReservationDeposit({ ...input, amountPence: 50001 }, client), /incompatible/);
    const partial = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_refund', amountRefundedPence: 10000 }, client);
    const second = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_refund2', amountRefundedPence: 20000 }, client);
    const again = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_refund2again', amountRefundedPence: 20000 }, client);
    assert.equal(partial.payments.length, 2); assert.equal(second.payments.length, 3); assert.equal(again.payments.length, 3); assert.equal(second.documents.length, 3);
    assert.equal(second.payments[1].signedAmountPence, -10000); assert.equal(second.payments[2].signedAmountPence, -10000); assert.equal(JSON.stringify(second.documents[0]), snapshot);
    const originalHistory = JSON.stringify(second.payments), originalDocuments = JSON.stringify(second.documents);
    const corrected = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_refundFailed', amountRefundedPence: 10000 }, client);
    assert.equal(corrected.payments.at(-1)?.kind, 'refund-correction'); assert.equal(corrected.payments.at(-1)?.signedAmountPence, 10000);
    assert.equal(corrected.documents.at(-1)?.title, 'Refund correction receipt'); assert.match(corrected.payments.at(-1)?.reason ?? '', /no new payment was charged/);
    assert.equal(JSON.stringify(corrected.payments.slice(0, 3)), originalHistory); assert.equal(JSON.stringify(corrected.documents.slice(0, 3)), originalDocuments);
    assert.equal(saleWorkspaceTotals(corrected.draft, corrected.payments).confirmedPaid, 40000);
    // Both financial and no-op event identities remain harmless when replayed after a later failure.
    for (const eventId of ['evt_refund2', 'evt_refund2again']) {
      const replay = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId, amountRefundedPence: 20000 }, client);
      assert.equal(replay.revision, corrected.revision); assert.equal(replay.payments.length, 4);
    }
    await assert.rejects(recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_refundFailed', amountRefundedPence: 0 }, client), /different details/);
    const succeededAgain = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_refundSucceededAgain', amountRefundedPence: 20000 }, client);
    assert.equal(succeededAgain.payments.length, 5); assert.equal(succeededAgain.payments.at(-1)?.signedAmountPence, -10000);
    const allFailed = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_allRefundsFailed', amountRefundedPence: 0 }, client);
    const failureReplay = await recordStripeReservationRefund({ dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId, eventId: 'evt_allRefundsFailed', amountRefundedPence: 0 }, client);
    assert.equal(allFailed.payments.at(-1)?.signedAmountPence, 20000); assert.equal(allFailed.documents.length, 6); assert.equal(failureReplay.revision, allFailed.revision);
    assert.equal(saleWorkspaceTotals(allFailed.draft, allFailed.payments).confirmedPaid, 50000);
    assert.equal(JSON.stringify(allFailed.documents.slice(0, 3)), originalDocuments);
    const saved = (await client.query('SELECT state FROM sale_workspace WHERE dealer_id = $1 AND id = $2::uuid', [input.dealerId, allFailed.id])).rows[0].state as SaleWorkspaceRecord;
    assert.ok(saved.documentArchives?.[allFailed.documents.at(-1)!.id].sha256);
  } finally { client.release(); }
});

test('a failed refund restores real funds even after later payments and keeps any customer credit visible', async () => {
  const f = fixture(); const client = await f.database.connect();
  try {
    const input = { dealerId: 'fixture-dealer', reservationId, vehicleId, customerName: 'Stripe buyer', email: 'stripe@test.invalid', phone: '', vehicleTitle: 'A real stock car', expectedPricePence: 50000, amountPence: 50000, currency: 'gbp', paymentIntentId: 'pi_creditFixture', eventId: 'evt_creditDeposit' };
    await recordStripeReservationDeposit(input, client);
    const refund = { dealerId: input.dealerId, reservationId, paymentIntentId: input.paymentIntentId };
    const refunded = await recordStripeReservationRefund({ ...refund, eventId: 'evt_creditRefund', amountRefundedPence: 50000 }, client);
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    await f.store.mutate({ id: refunded.id, expectedRevision: refunded.revision, requestId: randomUUID(), actor: 'Accounts', command: { action: 'payment', payment: { amount: '500', method: 'Cash', date, reference: '', kind: 'final-payment', status: 'confirmed' } } });
    const corrected = await recordStripeReservationRefund({ ...refund, eventId: 'evt_creditRefundFailed', amountRefundedPence: 0 }, client);
    assert.equal(saleWorkspaceTotals(corrected.draft, corrected.payments).balance, -50000); assert.equal(corrected.documents.at(-1)?.balanceAtIssue, -50000);
    const updated = await f.store.mutate({ id: corrected.id, expectedRevision: corrected.revision, requestId: randomUUID(), actor: 'Accounts', command: { action: 'update', draft: { ...corrected.draft, notes: 'Customer credit requires review.' } } });
    assert.equal(saleWorkspaceTotals(updated.sale.draft, updated.sale.payments).balance, -50000);
    await assert.rejects(f.store.mutate({ id: corrected.id, expectedRevision: updated.sale.revision, requestId: randomUUID(), actor: 'Accounts', command: { action: 'provider-refund-correction', paymentId: corrected.payments[0].id, amount: '100', reason: 'Injected staff command', date } }), (e: unknown) => e instanceof SaleWorkspaceError && e.status === 403);
    await assert.rejects(f.store.mutate({ id: corrected.id, expectedRevision: updated.sale.revision, requestId: randomUUID(), actor: 'Accounts', command: { action: 'update', draft: { ...updated.sale.draft, price: '400' } } }), /cannot exceed/);
    await assert.rejects(f.store.mutate({ id: corrected.id, expectedRevision: updated.sale.revision, requestId: randomUUID(), actor: 'Accounts', command: { action: 'reverse', paymentId: corrected.payments.at(-1)!.id, reason: 'No duplicate correction', date } }), /original payment/);
  } finally { client.release(); }
});

test('A4 rejection rolls back invoice numbering and issuance without changing a received deposit',async()=>{
  const f=fixture('x'.repeat(601));
  let sale=(await f.store.mutate({draft:draft(),requestId:randomUUID(),actor:'Staff'})).sale;
  sale=(await f.store.mutate({id:sale.id,expectedRevision:sale.revision,requestId:randomUUID(),actor:'Staff',command:{action:'invoice-payment',payment:{amount:'500',method:'Cash',date:new Date().toISOString().slice(0,10),reference:'A4-RECEIVED',kind:'deposit',status:'confirmed'}}})).sale;
  await f.reviewed(sale);
  const before=JSON.stringify(await f.store.get(sale.id));
  await assert.rejects(f.store.mutate({id:sale.id,expectedRevision:sale.revision,requestId:randomUUID(),actor:'Staff',command:{action:'issue-invoice',kind:'deposit',acknowledge:true}}),/600 characters/);
  assert.equal(JSON.stringify(await f.store.get(sale.id)),before);
  assert.equal(f.vehicle().inventory_status,'reserved');
});

test('email acceptance merges into the current revision without overwriting a concurrent payment', async () => {
  const f = fixture();
  let a = (await f.store.mutate({ draft: draft(), requestId: randomUUID(), actor: 'Staff' })).sale;
  await f.reviewed(a);
  a = (await f.store.mutate({ id: a.id, expectedRevision: a.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'document', type: 'invoice' } })).sale;
  const delivery = { id: 'email-request-test', documentId: a.documents[0].id, to: a.draft.email, status: 'sending' as const, attemptedAt: new Date().toISOString() };
  a = (await f.store.mutate({ id: a.id, expectedRevision: a.revision, requestId: 'email-start-test', actor: 'Staff', command: { action: 'email-status', delivery } })).sale;
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const paid = await f.store.mutate({ id: a.id, expectedRevision: a.revision, requestId: randomUUID(), actor: 'Other staff', command: { action: 'payment', payment: { amount: '500', method: 'Cash', date, reference: '', kind: 'deposit', status: 'confirmed' } } });
  const finished = await f.store.finishEmail(a.id, 'email-finish-test', { action: 'email-status', delivery: { ...delivery, status: 'sent', sentAt: new Date().toISOString(), providerId: 'resend-test' } }, 'Staff');
  assert.equal(finished.sale.revision, paid.sale.revision + 1); assert.equal(finished.sale.payments.length, 1); assert.equal(finished.sale.documents.length, 2); assert.equal(finished.sale.emailDeliveries?.[0].status, 'sent');
});

test('deposit and completion atomically update stock and archives; stock conflict rolls back payment and numbering', async () => {
  const f = fixture();
  const a = (await f.store.mutate({ requestId: randomUUID(), draft: draft(), actor: 'Staff' })).sale;
  const b = (await f.store.mutate({ requestId: randomUUID(), draft: draft(), actor: 'Other staff' })).sale;
  const payment = { amount: '500', method: 'Cash', date: new Date().toISOString().slice(0,10), reference: '', kind: 'deposit', status: 'confirmed' } as const;
  const reserved = await f.store.mutate({ id: a.id, requestId: randomUUID(), expectedRevision: a.revision, actor: 'Staff', command: { action: 'take-deposit', payment } });
  assert.equal(f.vehicle().inventory_status, 'reserved'); assert.equal(reserved.sale.documents.length, 3);
  await assert.rejects(f.store.mutate({ id: b.id, requestId: randomUUID(), expectedRevision: b.revision, actor: 'Other staff', command: { action: 'take-deposit', payment } }), /another customer/);
  assert.equal((await f.store.get(b.id)).payments.length, 0);
  const paid = await f.store.mutate({ id: a.id, requestId: randomUUID(), expectedRevision: reserved.sale.revision, actor: 'Staff', command: { action: 'payment', payment: { ...payment, amount: '11500', kind: 'final-payment' } } });
  const checked = await f.store.mutate({ id: a.id, expectedRevision: paid.sale.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'checklists', completion: Object.fromEntries(saleCompletionChecklistItems.map(item => [item.id, 'checked'])) } });
  await f.reviewed(checked.sale);
  const requestId = randomUUID();
  const finished = await f.store.mutate({ id: a.id, requestId, expectedRevision: checked.sale.revision, actor: 'Staff', command: { action: 'complete-sale', acknowledge: true } });
  assert.equal(f.vehicle().inventory_status, 'sold'); assert.ok(finished.sale.completedAt); assert.equal(finished.sale.draft.fulfilment?.completedAt, undefined);
  for (const id of finished.sale.packDocumentIds!) assert.ok((await f.store.pdf(a.id, id)).archive.content);
  const retry = await f.store.mutate({ id: a.id, requestId, expectedRevision: checked.sale.revision, actor: 'Staff', command: { action: 'complete-sale', acknowledge: true } });
  assert.equal(retry.replayed, true); assert.equal(retry.sale.documents.length, finished.sale.documents.length);
});

test('the production store issues invoices without AI approval and still checks exact ledger integrity', async () => {
  const f = fixture(); const sale = (await f.store.mutate({ draft: draft(), requestId: randomUUID(), actor: 'Staff' })).sale;
  const invoice = (record: SaleWorkspaceRecord) => f.store.mutate({ id: record.id, expectedRevision: record.revision, requestId: randomUUID(), actor: 'Staff', command: { action: 'document', type: 'invoice' } });
  const issued = await invoice(sale); assert.equal(issued.document?.type, 'invoice');
  const stale = structuredClone(issued.sale); stale.finalReview = { id:randomUUID(),checkedAt:new Date().toISOString(),reviewedRevision:0,status:'unavailable',issues:[],summary:'Historical outage' }; f.seed(stale);
  const changed = (await f.store.mutate({ id: stale.id, expectedRevision: stale.revision, requestId: randomUUID(), actor:'Staff', command:{action:'update',draft:{...stale.draft,notes:'Edited without another AI check'}} })).sale;
  assert.equal((await invoice(changed)).document?.type,'invoice');
  const corrupted = structuredClone(changed); corrupted.documents[0].snapshot.totals.balance++; f.seed(corrupted);
  await assert.rejects(invoice(corrupted), /saved amounts/);
  assert.equal((await f.store.get(corrupted.id)).revision, corrupted.revision);
  const duplicate = structuredClone(sale);
  const payment = { id: randomUUID(),amount:'100',amountPence:10000,signedAmountPence:10000,method:'Cash',date:'2026-11-04',reference:'',kind:'deposit' as const,status:'confirmed' as const,recordedBy:'Staff',recordedAt:new Date().toISOString() };
  duplicate.payments = [payment,{...payment}]; f.seed(duplicate);
  await assert.rejects(invoice(duplicate), /Duplicate payment/);
  const signed = structuredClone(sale); signed.payments = [{...payment,signedAmountPence:-10000}]; f.seed(signed);
  await assert.rejects(invoice(signed), /incorrect sign/);
});

test('the store exposes external review staleness and returned list labels without returning private return notes',async()=>{
 const f=fixture();const sale=(await f.store.mutate({draft:draft(),requestId:randomUUID(),actor:'Staff'})).sale;
 await f.reviewed(sale);
 const reviewed=await f.store.get(sale.id);
 assert.equal(reviewed.finalReviewContextStale,false);
 reviewed.finalReview!.contextHash='b'.repeat(64);f.seed(reviewed);
 assert.equal((await f.store.get(sale.id)).finalReviewContextStale,true);
 assert.equal((await f.store.mutate({id:sale.id,expectedRevision:sale.revision,requestId:randomUUID(),actor:'Staff',command:{action:'document',type:'invoice'}})).document?.type,'invoice');
 const returned={...reviewed,returnReplacement:{transferId:randomUUID(),otherSaleId:randomUUID(),otherReference:'SALE-REPLACEMENT',direction:'returned' as const,creditPence:1200000,reason:'Private reason',condition:'Private condition',mileage:42000,at:new Date().toISOString(),actor:'Private staff'}};
 f.seed(returned);
 const listed=(await f.store.list()).sales.find(row=>row.id===sale.id)!;
 assert.equal(listed.returnReplacement?.direction,'returned');
 assert.equal(listed.returnReplacement?.otherReference,'SALE-REPLACEMENT');
 assert.doesNotMatch(JSON.stringify(listed),/Private reason|Private condition|Private staff/);
});

test('deposits without reservation terms atomically reserve stock and archive one receipt and statement', async () => {
  for (const confirmPending of [false, true]) {
    const f = fixture(' \n ');
    let sale = (await f.store.mutate({ requestId: randomUUID(), draft: draft(), actor: 'Staff' })).sale;
    const other = (await f.store.mutate({ requestId: randomUUID(), draft: { ...draft(), customer: 'Competing buyer' }, actor: 'Other staff' })).sale;
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const payment = { amount: '500.05', method: 'Bank transfer', date, reference: 'Received funds', kind: 'deposit', status: 'confirmed' } as const;
    if (confirmPending) {
      sale = (await f.store.mutate({ id: sale.id, requestId: randomUUID(), expectedRevision: sale.revision, actor: 'Staff', command: { action: 'payment', payment: { ...payment, status: 'pending' } } })).sale;
      assert.equal(f.vehicle().inventory_status, 'available');
      assert.equal(sale.documents.length, 0);
    }
    const command = confirmPending ? { action: 'confirm', paymentId: sale.payments[0].id, reserveVehicle: true } as const : { action: 'take-deposit', payment } as const;
    const requestId = randomUUID();
    const input = { id: sale.id, requestId, expectedRevision: sale.revision, actor: 'Staff', command };
    const reserved = await f.store.mutate(input);
    assert.equal(f.vehicle().inventory_status, 'reserved');
    assert.equal(f.vehicle().source_price, 12345);
    assert.equal(reserved.sale.payments.length, 1);
    assert.equal(saleWorkspaceTotals(reserved.sale.draft, reserved.sale.payments).confirmedPaid, 50005);
    assert.deepEqual(reserved.sale.documents.map(d => d.type), ['receipt', 'statement']);
    assert.deepEqual(reserved.sale.packDocumentIds, reserved.sale.documents.map(d => d.id));
    const archives = new Map<string, string>();
    for (const id of reserved.sale.packDocumentIds!) {
      const archived = (await f.store.pdf(sale.id, id)).archive;
      assert.ok(archived.sha256);
      assert.ok(Buffer.from(archived.content, 'base64').subarray(0, 5).equals(Buffer.from('%PDF-')));
      archives.set(id, archived.content);
    }
    const replay = await f.store.mutate(input);
    assert.equal(replay.replayed, true);
    assert.equal(replay.sale.payments.length, 1);
    assert.equal(replay.sale.documents.length, 2);
    for (const [id, content] of archives) assert.equal((await f.store.pdf(sale.id, id)).archive.content, content);
    await assert.rejects(f.store.mutate({ id: other.id, requestId: randomUUID(), expectedRevision: other.revision, actor: 'Other staff', command: { action: 'take-deposit', payment } }), /another customer/);
    assert.equal((await f.store.get(other.id)).payments.length, 0);
    assert.equal((await f.store.get(other.id)).documents.length, 0);
    assert.equal(f.vehicle().audit_metadata.sourceFact, 'keep-me');
  }
});
