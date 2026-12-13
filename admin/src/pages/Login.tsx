import { useState } from 'react';
import { useLocation } from 'wouter';
import { Mail, Lock, Loader2, RefreshCw, Eye, EyeOff, ShieldCheck, ArrowRight, BarChart3, Users, PackageCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';

export default function Login() {
  const [, setLocation] = useLocation();
  const { signIn } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      toast('Welcome back, admin.', 'success');
      setLocation('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed.';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-background text-primary font-body">
      {/* Left Brand & Operations Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 bg-accent text-accent-foreground relative overflow-hidden flex-col justify-between p-10 xl:p-12">
        {/* Subtle decorative background rings */}
        <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 w-[28rem] h-[28rem] rounded-full bg-white/5" />

        {/* Top Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-sm border border-white/15 flex items-center justify-center">
            <RefreshCw size={18} />
          </div>
          <div className="leading-tight">
            <p className="text-base font-semibold tracking-tight">ReWearX</p>
            <p className="text-xs text-white/70">Admin Console</p>
          </div>
        </div>

        {/* Center Hero Copy & Mini Dashboard Preview */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="relative z-10 my-auto py-8 space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-white/90">
            <ShieldCheck size={14} />
            <span>Platform Operations &amp; Moderation</span>
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl xl:text-4xl font-semibold tracking-tight leading-tight">
              Manage circular fashion at scale.
            </h2>
            <p className="text-sm text-white/75 leading-relaxed max-w-md">
              Monitor marketplace listings, resolve user reports and disputes, and keep ReWearX running smoothly from one unified workspace.
            </p>
          </div>

          {/* Dashboard-style preview cards */}
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl bg-white/10 border border-white/10 p-3.5 backdrop-blur-sm">
              <Users size={16} className="text-white/80 mb-2" />
              <p className="text-xs text-white/70">Users</p>
              <p className="text-sm font-semibold mt-0.5">Moderation</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/10 p-3.5 backdrop-blur-sm">
              <PackageCheck size={16} className="text-white/80 mb-2" />
              <p className="text-xs text-white/70">Listings</p>
              <p className="text-sm font-semibold mt-0.5">Approvals</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/10 p-3.5 backdrop-blur-sm">
              <BarChart3 size={16} className="text-white/80 mb-2" />
              <p className="text-xs text-white/70">Analytics</p>
              <p className="text-sm font-semibold mt-0.5">Live Metrics</p>
            </div>
          </div>
        </motion.div>

        {/* Bottom Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-white/65 border-t border-white/10 pt-5">
          <span>ReWearX Internal Portal</span>
          <span>Authorized personnel only</span>
        </div>
      </div>

      {/* Right Sign-in Panel */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col items-center justify-center p-6 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full max-w-md"
        >
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-2.5 mb-8 justify-center">
            <div className="w-9 h-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
              <RefreshCw size={16} />
            </div>
            <div className="leading-tight">
              <p className="text-base font-semibold">ReWearX</p>
              <p className="text-xs text-muted-foreground">Admin console</p>
            </div>
          </div>

          <div className="bg-surface rounded-2xl border border-border shadow-sm p-7 sm:p-9">
            <div className="mb-7">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-accent-soft text-accent text-xs font-medium mb-3">
                Admin Access
              </span>
              <h1 className="text-2xl font-semibold text-primary tracking-tight">Welcome back</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Sign in with your administrator credentials to continue.
              </p>
            </div>

            <form onSubmit={onSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-sm font-medium text-primary">
                  Email address
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute top-1/2 -translate-y-1/2 left-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@rewearx.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-input border border-border focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent text-sm transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-sm font-medium text-primary">
                  Password
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute top-1/2 -translate-y-1/2 left-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    id="admin-password"
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-input border border-border focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent text-sm transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 -translate-y-1/2 right-2.5 h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer transition-colors"
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-accent text-accent-foreground font-medium text-sm hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Signing in…
                  </>
                ) : (
                  <>
                    Sign in to dashboard <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="mt-5 text-xs text-muted-foreground text-center">
            Trouble signing in? Contact the platform owner.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
