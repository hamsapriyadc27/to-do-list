import React, { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Database, KeyRound, Loader2 } from 'lucide-react';

interface SetupNoticeProps {
  missingConfig?: boolean;
}

export const SetupNotice: React.FC<SetupNoticeProps> = ({ missingConfig = true }) => {
  if (!missingConfig) return null;

  return (
    <section
      aria-label="Supabase setup required"
      className="paper-card-lg rounded-2xl p-5 sm:p-6 text-[#1E1B24]"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#DDD2FF] border-[1.5px] border-[#231F2A] flex items-center justify-center shrink-0">
          <Database className="w-5 h-5 text-[#1E1B24]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight">Connect Supabase to get started</h2>
          <p className="mt-1 text-sm text-[#4D4759] leading-relaxed">
            Done by Day stores your checklist in Supabase Postgres and authenticates with Supabase
            Auth. Configure these environment variables in AI Studio Secrets (no service-role key
            needed):
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-[#F4F1EA] border border-[#231F2A]/25 p-3.5 text-xs sm:text-sm space-y-1.5 font-mono text-[#1E1B24]">
        <div>SUPABASE_URL=https://your-project-ref.supabase.co</div>
        <div>SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key</div>
      </div>

      <p className="mt-3.5 text-xs sm:text-sm text-[#4D4759] leading-relaxed">
        Then run{' '}
        <code className="px-1.5 py-0.5 rounded bg-[#EFEAE0] border border-[#231F2A]/20 text-xs font-mono">
          supabase/migrations/001_create_tasks.sql
        </code>{' '}
        in your Supabase SQL Editor and reload the preview.
      </p>
    </section>
  );
};

interface AuthPanelProps {
  supabase: SupabaseClient;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ supabase }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter both your email and password.');
      return;
    }

    setSubmitting(true);
    const formatAuthError = (message: string) => {
      if (/failed to fetch|networkerror|load failed/i.test(message)) {
        return 'Could not reach your Supabase project. Check that SUPABASE_URL is correct and that your project is active (not paused) in the Supabase Dashboard.';
      }
      return message;
    };

    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setErrorMsg(formatAuthError(error.message));
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setErrorMsg(formatAuthError(error.message));
        } else if (!data.session) {
          setInfoMsg(
            'Account created. Check your inbox to confirm your email address, then sign in.'
          );
          setMode('signin');
        }
      }
    } catch {
      setErrorMsg(
        'Could not reach your Supabase project. Check that SUPABASE_URL is correct and that your project is active (not paused) in the Supabase Dashboard.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label={mode === 'signin' ? 'Sign in' : 'Create account'}
      className="paper-card-lg rounded-2xl p-5 sm:p-6 max-w-md mx-auto w-full"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#BDF3D8] border-[1.5px] border-[#231F2A] flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4 text-[#1E1B24]" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-bold text-[#1E1B24]">
            {mode === 'signin' ? 'Sign in to your list' : 'Create an account'}
          </h2>
        </div>

        <div className="flex items-center rounded-lg border-[1.5px] border-[#231F2A] overflow-hidden bg-[#F5F1E8]">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'signin' ? 'bg-[#DDD2FF] text-[#1E1B24]' : 'text-[#4D4759] hover:text-[#1E1B24]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`px-2.5 py-1.5 text-xs font-semibold border-l-[1.5px] border-[#231F2A] transition-colors whitespace-nowrap ${
              mode === 'signup' ? 'bg-[#DDD2FF] text-[#1E1B24]' : 'text-[#4D4759] hover:text-[#1E1B24]'
            }`}
          >
            Sign up
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="auth-email" className="block text-xs font-semibold text-[#1E1B24] mb-1">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border-[1.5px] border-[#231F2A] text-sm text-[#1E1B24] placeholder:text-[#7A7288] focus:outline-none focus:ring-2 focus:ring-[#9E84F7]"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-semibold text-[#1E1B24] mb-1">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border-[1.5px] border-[#231F2A] text-sm text-[#1E1B24] placeholder:text-[#7A7288] focus:outline-none focus:ring-2 focus:ring-[#9E84F7]"
          />
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-lg bg-[#FEE2E2] border border-[#B91C1C]/40 px-3 py-2 text-xs font-medium text-[#991B1B]"
          >
            {errorMsg}
          </p>
        )}

        {infoMsg && (
          <p
            role="status"
            className="rounded-lg bg-[#DCFCE7] border border-[#15803D]/30 px-3 py-2 text-xs font-medium text-[#166534]"
          >
            {infoMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="paper-btn w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#DDD2FF] hover:bg-[#D0C1FF] text-[#1E1B24] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F2A]"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>{mode === 'signin' ? 'Sign in' : 'Create account'}</span>
        </button>
      </form>
    </section>
  );
};
