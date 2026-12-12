import { createContext, useContext, useState, ReactNode, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, XCircle, Info } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface ToastCtx {
  toast: (msg: string, type?: ToastType) => void;
  showToast: (msg: string, type?: ToastType) => void;
}

const Ctx = createContext<ToastCtx | null>(null);

export function useToast() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast must be used in ToastProvider');
  return ctx;
}

const STYLES: Record<ToastType, { icon: ReactNode; className: string }> = {
  success: { icon: <CheckCircle2 size={16} className="text-emerald-600" />, className: 'border-emerald-200' },
  error: { icon: <XCircle size={16} className="text-red-600" />, className: 'border-red-200' },
  info: { icon: <Info size={16} className="text-sky-600" />, className: 'border-border' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; type: ToastType }[]>([]);
  const toast = useCallback((msg: string, type: ToastType = 'success') => {
    const id = Date.now() + Math.random();
    setItems((p) => [...p, { id, msg, type }]);
    setTimeout(() => setItems((p) => p.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <Ctx.Provider value={{ toast, showToast: toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 left-4 sm:left-auto z-[100] flex flex-col items-end gap-2 pointer-events-none"
      >
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              role={t.type === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.15 }}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-lg border bg-surface shadow-lg w-full sm:w-auto sm:min-w-[280px] max-w-sm ${STYLES[t.type].className}`}
            >
              {STYLES[t.type].icon}
              <span className="text-sm font-medium text-primary">{t.msg}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
