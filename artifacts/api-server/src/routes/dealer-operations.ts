import { accountInvitationManagementRouter } from './account-invitations';
import { currentDealerId, currentTenant } from "../lib/tenant-context";
import { Router, type Request, type Response } from 'express';
import { clerkClient } from '@clerk/express';
import { pool } from '@workspace/db';
import { requirePermission, requireStaff } from '../middlewares/staff-auth';
import { isStaffRole } from '../lib/staff-permissions';
import { paymentLedgerCsv, type PaymentLedgerSale } from '../lib/dealer-operations';
import { sharedStaffPortalForDealer, sharedStaffPortalForHost } from '../lib/shared-staff-portal';
const router = Router();
const dealerId = () => currentDealerId();
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
class OperationError extends Error { constructor(message: string, public status = 400) { super(message); } }
function fail(req: Request, res: Response, error: unknown) {
  if (error instanceof OperationError) { res.status(error.status).json({ error: error.message }); return; }
  req.log.error({ err: error }, 'Dealer operations request failed');
  const missing = ['42P01', '42703'].includes((error as { code?: string }).code ?? '');
  res.status(missing ? 503 : 500).json({ error: missing ? 'Dealer operations requires the prepared database migrations on this deployment.' : 'Dealer operations could not be loaded or saved.' });
}
async function sales() {
  const result = await pool.query<PaymentLedgerSale>(`SELECT sale.reference, sale.draft, sale.payments,
    ARRAY(SELECT jsonb_build_object('id', document->'id', 'number', document->'number')
      FROM jsonb_array_elements(sale.documents) WITH ORDINALITY AS item(document, position)
      ORDER BY position) AS documents
    FROM sale_workspace sw
    CROSS JOIN LATERAL jsonb_to_record(sw.state)
      AS sale(reference text, draft jsonb, payments jsonb, documents jsonb)
    WHERE sw.dealer_id=$1 ORDER BY sw.updated_at DESC`, [dealerId()]);
  return result.rows;
}
function exportDate(value: unknown): string | undefined {
  if (value === undefined) return;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0,10) !== value) throw new OperationError('Choose valid export dates.');
  return value;
}
router.get('/dealer-operations/payments.csv', requireStaff, requirePermission('finance.export'), async (req, res) => {
  try {
    const from = exportDate(req.query.from); const to = exportDate(req.query.to);
    if (from && to && from > to) throw new OperationError('The export end date must follow the start date.');
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"');
    res.send(paymentLedgerCsv(await sales(), { from, to }));
  } catch (error) { fail(req, res, error); }
});
router.get('/staff/access', requireStaff, (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.json({ role: req.staff!.role, permissions: req.staff!.permissions, user: { authUserId: req.staff!.authUserId, name: req.staff!.name, email: req.staff!.email } });
});
function member(row: Record<string, any>) { return { id: row.id, authUserId: row.auth_user_id, name: row.name, email: row.email, role: row.role, active: !row.disabled_at, createdAt: row.created_at, lastSeenAt: row.last_seen_at, sharedSignIn: Boolean(row.shared_staff_identity), sharedLinked: Boolean(row.shared_linked) }; }
router.use('/staff/team/invitations', requireStaff, requirePermission('team.manage'), accountInvitationManagementRouter('staff'));
router.get('/staff/team', requireStaff, requirePermission('team.manage'), async (req, res) => {
  try {
    const sharedAvailable = Boolean(sharedStaffPortalForDealer(dealerId()) && currentTenant()?.plan === 'full_portal' && !currentTenant()?.demo);
    const result = await pool.query(`SELECT u.*, EXISTS (
      SELECT 1 FROM portal_users s WHERE s.dealer_id=u.dealer_id AND s.legacy_portal_user_id=u.id
      AND s.shared_staff_identity AND s.disabled_at IS NULL
    ) AS shared_linked FROM portal_users u WHERE u.dealer_id=$1 AND u.legacy_portal_user_id IS NULL ORDER BY u.created_at`, [dealerId()]);
    res.setHeader('Cache-Control','no-store'); res.json({ members: result.rows.map(member), sharedAvailable });
  } catch (error) { fail(req,res,error); }
});
router.post('/staff/team', requireStaff, requirePermission('team.manage'), async (req,res) => {
  try {
    if(sharedStaffPortalForHost(req.get('host')))throw new OperationError('Send a staff invitation to add someone to the shared portal.',409);
    if(currentTenant()?.demo)throw new OperationError('Add other staff after live conversion. The platform can arrange the dealership owner’s setup invitation.',409);
    const role = req.body?.role;
    if (!isStaffRole(role)) throw new OperationError('Choose owner, salesperson or accounts.');
    const authUserId = typeof req.body?.authUserId === 'string' ? req.body.authUserId.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!authUserId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new OperationError('Enter the email address of an existing registered account.');
    const profile = authUserId ? await clerkClient.users.getUser(authUserId) : (await clerkClient.users.getUserList({ emailAddress: [email], limit: 2 })).data[0];
    if (!profile) throw new OperationError('This account has not registered yet. Ask the staff member to register, then add their email here.',404);
    const primaryEmail = profile.primaryEmailAddress?.emailAddress ?? profile.emailAddresses[0]?.emailAddress ?? null;
    const name = [profile.firstName,profile.lastName].filter(Boolean).join(' ') || profile.username || primaryEmail;
    const result = await pool.query('INSERT INTO portal_users (dealer_id,auth_user_id,email,name,role) VALUES($1,$2,$3,$4,$5) ON CONFLICT (dealer_id,auth_user_id) DO NOTHING RETURNING *', [dealerId(), profile.id,primaryEmail,name,role]);
    if (!result.rows[0]) throw new OperationError('That account is already on the staff list. Change its role from the existing row.',409);
    res.status(201).json({ member: member(result.rows[0]) });
  } catch(error) { fail(req,res,error); }
});
router.patch('/staff/team/:id', requireStaff, requirePermission('team.manage'), async (req,res) => {
  const client = await pool.connect();
  try {
    if (!uuid(req.params.id) || (req.body?.role !== undefined && !isStaffRole(req.body.role)) || (req.body?.active !== undefined && typeof req.body.active !== 'boolean') || (req.body?.role === undefined && req.body?.active === undefined)) throw new OperationError('Check the staff role and access settings.');
    await client.query('BEGIN'); await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`portal-staff:${dealerId()}`]);
    const selected = await client.query('SELECT * FROM portal_users WHERE dealer_id=$1 AND id=$2::uuid FOR UPDATE',[dealerId(),req.params.id]);
    const current = selected.rows[0]; if (!current || current.legacy_portal_user_id) throw new OperationError('Staff member not found. Manage access on the original staff record.',404);
    const role = req.body.role ?? current.role;
    const active = req.body.active ?? !current.disabled_at;
    if (current.role === 'owner' && !current.disabled_at && (role !== 'owner' || !active)) {
      const realm = sharedStaffPortalForDealer(dealerId()) ? Boolean(current.shared_staff_identity) : null;
      const owners = await client.query(`SELECT count(*)::int AS count FROM portal_users s
        LEFT JOIN portal_users legacy ON legacy.id=s.legacy_portal_user_id AND legacy.dealer_id=s.dealer_id
        WHERE s.dealer_id=$1 AND s.disabled_at IS NULL AND ($2::boolean IS NULL OR s.shared_staff_identity=$2)
          AND (s.legacy_portal_user_id IS NULL OR (legacy.id IS NOT NULL AND legacy.disabled_at IS NULL AND NOT legacy.shared_staff_identity))
          AND COALESCE(legacy.role,s.role)='owner'`,[dealerId(),realm]);
      if (owners.rows[0].count <= 1) throw new OperationError(realm === null
        ? 'Keep at least one active owner. Add another owner before changing this account.'
        : 'Keep at least one active owner for this sign-in. Invite another owner before changing this account.',409);
    }
    const result = await client.query('UPDATE portal_users SET role=$3,disabled_at=$4 WHERE dealer_id=$1 AND id=$2::uuid RETURNING *',[dealerId(),req.params.id,role,active ? null : new Date()]);
    await client.query('COMMIT'); res.json({ member: member(result.rows[0]) });
  } catch(error) { await client.query('ROLLBACK'); fail(req,res,error); } finally { client.release(); }
});
export default router;
