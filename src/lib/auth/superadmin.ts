// Superadmins (the app's operators) are named accounts, never a whole email domain: anyone can sign
// up with any address, unverified, so a domain proves nothing. Email addresses are unique in Firebase
// Auth, so a listed address can only be used by its existing account.
// Keep in step with isSuperadmin() in firestore.rules.
export const SUPERADMIN_EMAILS = ['j.beneitez@weareenzyme.com'];

export const isSuperadminEmail = (email?: string | null): boolean =>
  !!email && SUPERADMIN_EMAILS.includes(String(email).trim().toLowerCase());
