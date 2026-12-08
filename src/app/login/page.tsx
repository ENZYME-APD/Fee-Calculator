"use client";
import React, { useState, Suspense } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup, updateProfile, sendEmailVerification, reload, signOut } from 'firebase/auth';
import { auth, db, googleProvider } from '@/lib/firebase/config';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter, useSearchParams } from 'next/navigation';
import { bootstrapCompanyData } from '@/lib/firebase/db';
import { fetchInvitePreview, InvitePreview } from '@/lib/invites';
import { Building2, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { User as FirebaseUser } from 'firebase/auth';

// Provisions (or joins) a company server-side — see src/app/api/auth/provision/route.ts
// for why this can't be a direct client-side Firestore write.
async function provision(
  firebaseUser: FirebaseUser,
  payload: { mode: 'signup'; companyName: string; displayName?: string } | { mode: 'invite'; token: string; displayName?: string }
): Promise<{ companyId: string; role: string }> {
  const idToken = await firebaseUser.getIdToken(true); // fresh, so a just-confirmed email counts
  const res = await fetch('/api/auth/provision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to provision account');
  return data;
}

// A sign-up waiting for its email to be confirmed: the workspace is created once it is.
const PENDING_KEY = 'pendingSignup';
const readPending = (): { companyName?: string; displayName?: string } => {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}'); } catch { return {}; }
};
const writePending = (v: { companyName?: string; displayName?: string } | null) => {
  try { if (v) localStorage.setItem(PENDING_KEY, JSON.stringify(v)); else localStorage.removeItem(PENDING_KEY); } catch { /* storage unavailable */ }
};

function LoginContent() {
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const isSignupParam = searchParams.get('signup') === 'true';
  // Where to go after signing in (e.g. back to an AI assistant's connection screen). Same-site paths only.
  const nextParam = searchParams.get('next') || '';
  const nextPath = nextParam.startsWith('/') && !nextParam.startsWith('//') && !nextParam.startsWith('/\\') ? nextParam : '/overview';
  const [isLogin, setIsLogin] = useState(!isSignupParam);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const router = useRouter();
  const [inviteData, setInviteData] = useState<InvitePreview | null>(null);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null); // waiting for this address to be confirmed
  const [notice, setNotice] = useState('');

  const sendConfirmation = async (u: FirebaseUser) => {
    await sendEmailVerification(u, { url: `${window.location.origin}/login?verify=1` });
  };

  // Creates the workspace once the email is confirmed
  const finishSignup = async () => {
    const u = auth.currentUser;
    if (!u) { setVerifyEmail(null); setIsLogin(true); return; }
    await reload(u);
    if (!u.emailVerified) { setError('Not confirmed yet. Open the link in the email we sent you, then try again.'); return; }
    const pending = readPending();
    const cName = (pending.companyName || '').trim() || `${pending.displayName || u.displayName || 'My'} Workspace`;
    const { companyId } = await provision(u, { mode: 'signup', companyName: cName, displayName: pending.displayName || u.displayName || undefined });
    await bootstrapCompanyData(companyId, u.uid);
    writePending(null);
    router.push(nextPath);
  };

  // Coming back from the confirmation link in this browser: carry on
  React.useEffect(() => {
    if (searchParams.get('verify') !== '1') return;
    auth.authStateReady().then(async () => {
      const u = auth.currentUser;
      if (!u) { setNotice('Email confirmed. Sign in to finish creating your workspace.'); return; }
      const existing = await getDoc(doc(db, 'users', u.uid));
      if (existing.exists()) { router.push(nextPath); return; }
      setVerifyEmail(u.email);
      setLoading(true);
      try { await finishSignup(); } catch (err: any) { setError(err.message || 'Could not create the workspace.'); }
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (inviteToken) {
      setIsLogin(false);
      // Read through /api/invites/preview — the invitee isn't signed in yet,
      // so a direct Firestore query on `invites` is denied by the rules.
      fetchInvitePreview(inviteToken).then(data => {
        if (data) {
          setInviteData(data);
          setEmail(data.email);
        } else {
          setError('This invite link is invalid or expired.');
        }
      }).catch(() => {
        setError('Could not verify this invite. Please reload the page and try again.');
      });
    }
  }, [inviteToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        // Signed up but the workspace isn't created yet (email not confirmed when they left)
        const existing = await getDoc(doc(db, 'users', cred.user.uid));
        if (!existing.exists()) {
          setVerifyEmail(cred.user.email);
          if (cred.user.emailVerified) await finishSignup();
          setLoading(false);
          return;
        }
        router.push(nextPath);
      } else {
        // Sign up
        if (!inviteData && !companyName.trim()) throw new Error("Company name is required");
        // 1. Check if we have invite data
        if (inviteData) {
          let userCred;
          try {
            // Try to create the user first
            userCred = await createUserWithEmailAndPassword(auth, email, password);
            await updateProfile(userCred.user, { displayName });
          } catch (err: any) {
            if (err.code === 'auth/email-already-in-use') {
              // User exists, try signing them in
              userCred = await signInWithEmailAndPassword(auth, email, password);
            } else {
              throw err;
            }
          }
          // Server validates the invite belongs to this email and assigns
          // companyId/role — the client can no longer set these directly.
          await provision(userCred.user, { mode: 'invite', token: inviteToken!, displayName });
        } else {
          // Normal Sign up (No invite)
          if (!companyName.trim()) throw new Error("Company name is required");

          const userCred = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(userCred.user, { displayName });
          // The workspace is created once the email address is confirmed
          writePending({ companyName, displayName });
          await sendConfirmation(userCred.user);
          setVerifyEmail(userCred.user.email);
          setLoading(false);
          return;
        }
        router.push(nextPath);
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    }
    setLoading(false);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email) {
      setError('Please enter your email address first.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setResetSent(true);
    } catch (err: any) {
      setError(err.message || 'Failed to send reset email.');
    }
    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      
      const userDocRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userDocRef);
      
      if (userDoc.exists()) {
        if (inviteData) {
          await provision(user, { mode: 'invite', token: inviteToken! });
        }
        router.push(nextPath);
      } else {
        if (inviteData) {
          await provision(user, { mode: 'invite', token: inviteToken!, displayName: user.displayName || undefined });
        } else {
          const cName = companyName.trim() || `${user.displayName || 'My'} Workspace`;
          const { companyId } = await provision(user, { mode: 'signup', companyName: cName, displayName: user.displayName || undefined });
          await bootstrapCompanyData(companyId, user.uid);
        }
        router.push(nextPath);
      }
    } catch (err: any) {
      setError(err.message || 'Google Sign-in failed.');
    }
    setLoading(false);
  };

  if (verifyEmail) {
    return (
      <div className="min-h-screen w-full flex-1 flex items-center justify-center bg-ink-50 dark:bg-ink-950 p-4">
        <div className="max-w-md w-full bg-white dark:bg-ink-900 rounded-3xl shadow-xl border border-ink-200 dark:border-ink-800 p-8 text-center space-y-4">
          <div className="flex justify-center"><div className="bg-accent-600 p-3 rounded-2xl"><Building2 size={32} className="text-white" /></div></div>
          <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">Confirm your email</h2>
          <p className="text-sm text-ink-600 dark:text-ink-400">We sent a link to <strong className="text-ink-900 dark:text-ink-100">{verifyEmail}</strong>. Open it to confirm the address; your workspace is created as soon as it is. Check your spam folder if it doesn&apos;t arrive.</p>
          {error && <p className="text-sm text-negative-600 dark:text-negative-400">{error}</p>}
          {notice && <p className="text-sm text-positive-700 dark:text-positive-400">{notice}</p>}
          <button
            type="button"
            disabled={loading}
            onClick={async () => { setError(''); setLoading(true); try { await finishSignup(); } catch (err: any) { setError(err.message || 'Could not create the workspace.'); } setLoading(false); }}
            className="w-full py-3 rounded-xl font-bold text-white bg-accent-600 hover:bg-accent-700 disabled:opacity-60"
          >
            {loading ? 'Checking…' : 'I’ve confirmed it, continue'}
          </button>
          <div className="flex justify-center gap-4 text-sm">
            <button type="button" onClick={async () => { setError(''); if (auth.currentUser) { try { await sendConfirmation(auth.currentUser); setNotice('Sent again.'); } catch (err: any) { setError(err.message || 'Could not send the email.'); } } }} className="font-semibold text-accent-700 dark:text-accent-400 hover:underline">Send the email again</button>
            <button type="button" onClick={async () => { await signOut(auth); writePending(null); setVerifyEmail(null); setNotice(''); setError(''); }} className="font-semibold text-ink-500 dark:text-ink-400 hover:underline">Use another email</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex-1 flex items-center justify-center bg-ink-50 dark:bg-ink-950 p-4">
      <div className="max-w-md w-full bg-white dark:bg-ink-900 rounded-3xl shadow-xl border border-ink-200 dark:border-ink-800 p-8">
        <div className="flex justify-center mb-8">
          <div className="bg-accent-600 p-3 rounded-2xl">
            {inviteData ? <Users size={32} className="text-white" /> : <Building2 size={32} className="text-white" />}
          </div>
        </div>
        
        {!inviteData && !isResetting && (
          <div className="flex p-1 mb-8 bg-ink-100 dark:bg-ink-800/50 rounded-xl">
            <button
              type="button"
              onClick={() => { setIsLogin(true); setError(''); }}
              className={cn(
                "flex-1 py-2 text-sm font-bold rounded-lg transition-colors",
                isLogin ? "bg-white dark:bg-ink-900 text-accent-600 dark:text-accent-400 shadow-sm" : "text-ink-500 dark:text-ink-400 hover:text-ink-700 dark:hover:text-ink-200"
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setIsLogin(false); setError(''); }}
              className={cn(
                "flex-1 py-2 text-sm font-bold rounded-lg transition-colors",
                !isLogin ? "bg-white dark:bg-ink-900 text-accent-600 dark:text-accent-400 shadow-sm" : "text-ink-500 dark:text-ink-400 hover:text-ink-700 dark:hover:text-ink-200"
              )}
            >
              Create Workspace
            </button>
          </div>
        )}
        
        <h2 className="text-2xl font-bold text-center text-ink-900 dark:text-ink-50 mb-2">
          {isResetting ? 'Reset Password' : isLogin ? 'Welcome back' : (inviteData ? 'Accept your invite' : 'Create your workspace')}
        </h2>
        <p className="text-center text-ink-500 dark:text-ink-400 mb-8">
          {isResetting ? 'Enter your email to receive a reset link.' : isLogin ? 'Sign in to access your fee proposals.' : (inviteData ? `Create a password for ${email}` : 'Start your 7-day free trial today.')}
        </p>

        {error && (
          <div className="bg-negative-50 dark:bg-negative-900/30 text-negative-600 dark:text-negative-400 p-3 rounded-xl text-sm font-medium mb-6 text-center">
            {error}
          </div>
        )}

        {resetSent && (
          <div className="bg-positive-50 dark:bg-positive-900/30 text-positive-600 dark:text-positive-400 p-3 rounded-xl text-sm font-medium mb-6 text-center">
            Password reset email sent! Check your inbox.
          </div>
        )}

        {!isResetting ? (
          <>
            <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && !inviteData && !inviteToken && (
            <div>
              <label className="block text-sm font-medium text-ink-700 dark:text-ink-300 mb-1">Company name</label>
              <input 
                type="text" 
                required 
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                className="w-full px-4 py-2.5 border border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-950 text-ink-900 dark:text-ink-50 rounded-xl focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500 outline-none transition-colors"
                placeholder="e.g. Enzyme APD"
              />
            </div>
          )}
          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-ink-700 dark:text-ink-300 mb-1">Full name</label>
              <input 
                type="text" 
                required 
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                className="w-full px-4 py-2.5 border border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-950 text-ink-900 dark:text-ink-50 rounded-xl focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500 outline-none transition-colors"
                placeholder="John Doe"
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-ink-700 dark:text-ink-300 mb-1">Email</label>
            <input 
              type="email" 
              required 
              disabled={!!inviteData}
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 border border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-950 text-ink-900 dark:text-ink-50 rounded-xl focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500 outline-none transition-colors disabled:opacity-50"
              placeholder="you@company.com"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-sm font-medium text-ink-700 dark:text-ink-300">Password</label>
              {isLogin && (
                <button type="button" onClick={() => { setIsResetting(true); setError(''); setResetSent(false); }} className="text-xs text-accent-600 dark:text-accent-400 hover:underline font-medium">
                  Forgot password?
                </button>
              )}
            </div>
            <input 
              type="password" 
              required 
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 border border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-950 text-ink-900 dark:text-ink-50 rounded-xl focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500 outline-none transition-colors"
              placeholder="••••••••"
            />
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-accent-600 hover:bg-accent-700 text-white font-bold py-3 rounded-xl transition-colors disabled:opacity-50 mt-2"
          >
            {loading ? 'Processing...' : (isLogin ? 'Sign In' : (inviteData ? 'Accept Invite & Join' : 'Start Free Trial'))}
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-ink-200 dark:border-ink-800"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-white dark:bg-ink-900 text-ink-500">Or continue with</span>
            </div>
          </div>

          <button 
            type="button" 
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 bg-white dark:bg-ink-800 hover:bg-ink-50 dark:hover:bg-ink-700 text-ink-700 dark:text-ink-50 font-bold py-3 px-4 border border-ink-200 dark:border-ink-700 rounded-xl transition-colors disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" xmlns="http://www.w3.org/2000/svg"><g transform="matrix(1, 0, 0, 1, 27.009001, -39.238998)"><path fill="#4285F4" d="M -3.264 51.509 C -3.264 50.719 -3.334 49.969 -3.454 49.239 L -14.754 49.239 L -14.754 53.749 L -8.284 53.749 C -8.574 55.229 -9.424 56.479 -10.684 57.329 L -10.684 60.329 L -6.824 60.329 C -4.564 58.239 -3.264 55.159 -3.264 51.509 Z"/><path fill="#34A853" d="M -14.754 63.239 C -11.514 63.239 -8.804 62.159 -6.824 60.329 L -10.684 57.329 C -11.764 58.049 -13.134 58.489 -14.754 58.489 C -17.884 58.489 -20.534 56.379 -21.484 53.529 L -25.464 53.529 L -25.464 56.619 C -23.494 60.539 -19.444 63.239 -14.754 63.239 Z"/><path fill="#FBBC05" d="M -21.484 53.529 C -21.734 52.809 -21.864 52.039 -21.864 51.239 C -21.864 50.439 -21.724 49.669 -21.484 48.949 L -21.484 45.859 L -25.464 45.859 C -26.284 47.479 -26.754 49.299 -26.754 51.239 C -26.754 53.179 -26.284 54.999 -25.464 56.619 L -21.484 53.529 Z"/><path fill="#EA4335" d="M -14.754 43.989 C -12.984 43.989 -11.404 44.599 -10.154 45.789 L -6.734 42.369 C -8.804 40.429 -11.514 39.239 -14.754 39.239 C -19.444 39.239 -23.494 41.939 -25.464 45.859 L -21.484 48.949 C -20.534 46.099 -17.884 43.989 -14.754 43.989 Z"/></g></svg>
            Google
          </button>
        </form>


          </>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink-700 dark:text-ink-300 mb-1">Email</label>
              <input 
                type="email" 
                required 
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 border border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-950 text-ink-900 dark:text-ink-50 rounded-xl focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500 outline-none transition-colors"
                placeholder="you@company.com"
              />
            </div>
            <button 
              type="submit" 
              disabled={loading || resetSent}
              className="w-full bg-accent-600 hover:bg-accent-700 text-white font-bold py-3 rounded-xl transition-colors disabled:opacity-50 mt-2"
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
            <div className="mt-6 text-center text-sm">
              <button 
                type="button" 
                onClick={() => { setIsResetting(false); setError(''); setResetSent(false); }}
                className="text-ink-500 dark:text-ink-400 font-medium hover:text-ink-800 dark:hover:text-ink-200"
              >
                ← Back to login
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ink-50 dark:bg-ink-950 flex items-center justify-center text-ink-500">Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
}
