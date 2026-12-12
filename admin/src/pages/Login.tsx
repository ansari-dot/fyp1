import { useState } from 'react';
import { useLocation } from 'wouter';
import { Mail, Lock, Loader2, RefreshCw } from 'lucide-react';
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
    <div className="min-h-screen flex items-center justify-center bg-background text-primary font-body p-4">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-sm"
      >
        <div className="flex items-center gap-2.5 mb-6 justify-center">
          <div className="w-9 h-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
            <RefreshCw size={16} />
          </div>
          <div className="leading-tight">
            <p className="text-base font-semibold">ReWearX</p>
            <p className="text-xs text-muted-foreground">Admin console</p>
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-border shadow-sm p-6 sm:p-8">
          <h1 className="text-xl font-semibold text-primary">Sign in</h1>
          <p className="text-sm text-muted-foreground mt-1 mb-6">Use your admin account to continue.</p>

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-sm font-medium text-primary">
                Email
              </label>
              <div className="relative">
                <Mail size={15} className="absolute top-1/2 -translate-y-1/2 left-3 text-muted-foreground pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@rewearx.com"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-input border border-border focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-sm font-medium text-primary">
                Password
              </label>
              <div className="relative">
                <Lock size={15} className="absolute top-1/2 -translate-y-1/2 left-3 text-muted-foreground pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="w-full h-10 pl-9 pr-16 rounded-lg bg-input border border-border focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 -translate-y-1/2 right-2 h-7 px-2 rounded-md text-xs font-medium text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer"
                >
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 rounded-lg bg-accent text-accent-foreground font-medium text-sm hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Signing in…
                </>
              ) : (
                'Sign in'
              )}
            </button>
          </form>
        </div>

        <p className="mt-4 text-xs text-muted-foreground text-center">Trouble signing in? Contact the platform owner.</p>
      </motion.div>
    </div>
  );
}
