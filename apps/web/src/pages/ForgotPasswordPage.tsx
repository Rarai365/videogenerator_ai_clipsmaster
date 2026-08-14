import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiClientError } from "../lib/apiClient";
import { AuthLayout } from "../components/AuthLayout";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.post<{ message: string; devOnlyResetToken?: string | null }>(
        "/auth/password-reset/request",
        { email },
      );
      setSent(true);
      setDevToken(res.devOnlyResetToken ?? null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We'll send a reset link to your email.">
      {sent ? (
        <div className="space-y-4 text-sm text-slate-300">
          <p>If an account exists for {email}, a reset link has been sent.</p>
          {devToken && (
            <div className="rounded-lg bg-slate-800/60 p-3 text-xs">
              <p className="mb-1 text-slate-400">Local dev only — no email provider configured:</p>
              <Link to={`/reset-password?token=${devToken}`} className="font-mono text-brand-400 break-all">
                /reset-password?token={devToken}
              </Link>
            </div>
          )}
          <Link to="/login" className="font-medium text-brand-400 hover:text-brand-300">
            Back to login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-300">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
            />
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
