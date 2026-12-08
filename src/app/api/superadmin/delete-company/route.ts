import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { isSuperadminEmail } from '@/lib/auth/superadmin';

// Superadmin only: deletes a company with everything in it — its data in every collection, its
// users' records and their sign-in accounts. Refuses the caller's own company and companies still
// paying through Stripe (cancel the subscription first).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Every collection that holds company data (documents carry companyId)
const COMPANY_COLLECTIONS = [
  'projects', 'phases', 'allocations', 'projectCosts', 'payments', 'projectTasks', 'teamMembers', 'categories',
  'teamCategories', 'overheadsProfile', 'forecastProfile', 'invites', 'saved_blocks', 'documentBlocks',
  'activityLog', 'aiSettings', 'mcpTokens', 'mcpChanges', 'oauthGrants', 'oauthCodes',
];

async function deleteWhere(collection: string, companyId: string): Promise<number> {
  let count = 0;
  for (;;) {
    const snap = await adminDb!.collection(collection).where('companyId', '==', companyId).limit(400).get();
    if (snap.empty) return count;
    const batch = adminDb!.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    count += snap.size;
  }
}

export async function POST(req: Request) {
  if (!adminAuth || !adminDb) return NextResponse.json({ error: 'Server not configured' }, { status: 500 });
  const h = req.headers.get('authorization') || '';
  if (!h.startsWith('Bearer ')) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  let decoded;
  try { decoded = await adminAuth.verifyIdToken(h.slice(7)); } catch { return NextResponse.json({ error: 'Not signed in' }, { status: 401 }); }
  if (!isSuperadminEmail(decoded.email)) return NextResponse.json({ error: 'Superadmins only.' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const companyId = typeof body.companyId === 'string' ? body.companyId : '';
  if (!companyId) return NextResponse.json({ error: 'Missing company' }, { status: 400 });

  const me = (await adminDb.collection('users').doc(decoded.uid).get()).data();
  if (me?.companyId === companyId) return NextResponse.json({ error: 'You can\'t delete your own company.' }, { status: 400 });

  const companyRef = adminDb.collection('companies').doc(companyId);
  const company = (await companyRef.get()).data();
  if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 });
  if (company.stripeSubscriptionId && ['active', 'past_due', 'trialing'].includes(company.subscriptionStatus)) {
    return NextResponse.json({ error: 'This company still has a Stripe subscription. Cancel it in Stripe first.' }, { status: 409 });
  }

  // Its data
  const deleted: Record<string, number> = {};
  for (const c of COMPANY_COLLECTIONS) {
    const n = await deleteWhere(c, companyId);
    if (n) deleted[c] = n;
  }

  // Its users: their records and sign-in accounts
  const users = await adminDb.collection('users').where('companyId', '==', companyId).get();
  const removedUsers: string[] = [];
  for (const u of users.docs) {
    if (u.id === decoded.uid) continue;
    try { await adminAuth.deleteUser(u.id); } catch (e: unknown) {
      if ((e as { code?: string }).code !== 'auth/user-not-found') throw e;
    }
    await u.ref.delete();
    removedUsers.push(String(u.data().email || u.id));
  }

  await companyRef.delete();
  return NextResponse.json({ ok: true, company: company.name, users: removedUsers, deleted });
}
