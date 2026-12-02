'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react';

declare global {
  interface Window {
    __gracePreloadedBootstrap?: Promise<[Response, Response]>;
  }
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Pre-warm serverless workspace lambda while user types credentials
  useEffect(() => {
    void fetch('/api/cloud/workspace', { method: 'HEAD' }).catch(() => undefined);
  }, []);

  async function handleCredentialSignIn(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Please enter your authorized work email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        redirectTo?: string;
        user?: {
          userId: string;
          email: string;
          name: string;
          role: string;
          loginRoleLabel?: string;
          assignedBranch: string;
        };
      };
      if (!res.ok || !data.ok) {
        setErrorMessage(data.error || 'Invalid email address or password.');
        setLoading(false);
        return;
      }

      if (data.user) {
        try {
          window.sessionStorage.setItem(
            'grace_auth_session_v1',
            JSON.stringify({
              ...data.user,
              googleAuthenticated: false,
              otpVerified: true,
              authMode: 'password',
            })
          );
        } catch {
          // Ignore sessionStorage restrictions
        }
      }

      const safeNext =
        nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
          ? nextParam
          : data.redirectTo || '/home';

      // Start fetching workspace & drafts in parallel with route transition
      try {
        window.__gracePreloadedBootstrap = Promise.all([
          fetch('/api/cloud/workspace', { cache: 'no-store' }),
          fetch('/api/cloud/drafts', { cache: 'no-store' }),
        ]);
      } catch {
        // Fallback to normal mount bootstrap
      }

      router.push(safeNext);
    } catch {
      setErrorMessage('Unable to sign in right now. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#F7F9F6] flex items-center justify-center p-4 sm:p-6">
      {/* Subtle warm top ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-1/4 h-72 w-72 rounded-full bg-[#F5B942]/10 blur-3xl"
      />

      {/* Layered multi-shade green wave anchoring the bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[34vh] min-h-[210px] max-h-[340px]"
      >
        <svg
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          {/* Back wave: soft sage green */}
          <path
            d="M0,128 C240,48 480,208 740,148 C1000,88 1220,36 1440,112 L1440,320 L0,320 Z"
            fill="#CFE8D9"
          />
          {/* Middle wave: fresh solar emerald */}
          <path
            d="M0,176 C300,248 560,96 860,172 C1120,236 1290,144 1440,176 L1440,320 L0,320 Z"
            fill="#56A885"
            fillOpacity="0.65"
          />
          {/* Front wave: Grace Solar deep brand green */}
          <path
            d="M0,224 C280,164 580,282 900,218 C1140,170 1310,224 1440,204 L1440,320 L0,320 Z"
            fill="#17634B"
          />
          {/* Base accent wave: rich forest green along bottom edge */}
          <path
            d="M0,264 C360,308 720,230 1080,268 C1260,286 1360,264 1440,252 L1440,320 L0,320 Z"
            fill="#104638"
          />
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-[440px] bg-white border border-[#DCE5DB] rounded-2xl shadow-[0_20px_50px_-15px_rgba(16,70,56,0.18)] p-9 sm:p-10">
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src="/logo.png"
            alt="Grace Solar Tech"
            className="h-18 w-18 object-contain mb-3.5"
          />
          <h1 className="text-2xl font-semibold tracking-tight text-black">
            Grace Solar Tech
          </h1>
        </div>

        {errorMessage && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C84D4D]/30 bg-[#C84D4D]/5 px-3 py-2.5 text-xs text-[#C84D4D]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleCredentialSignIn} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-black mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-[#DDE5DC] bg-[#F7F9F6] focus:bg-white text-sm text-black placeholder:text-neutral-500 focus:outline-none focus:border-[#17634B] transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-black mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-neutral-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-10 py-3 rounded-xl border border-[#DDE5DC] bg-[#F7F9F6] focus:bg-white text-sm text-black placeholder:text-neutral-500 focus:outline-none focus:border-[#17634B] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-700 hover:text-black cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#17634B] hover:bg-[#123F32] disabled:opacity-60 text-white font-medium text-sm py-3 transition-colors cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F9F6] flex items-center justify-center text-xs text-neutral-600">
          Loading sign-in...
        </div>
      }
    >
      <LoginContent />
    </React.Suspense>
  );
}
