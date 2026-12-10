import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, XCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  toast: (message: string, type?: ToastType) => void;
}

const defaultToastContext: ToastContextType = {
  toast: () => {},
};

const ToastContext = createContext<ToastContextType>(defaultToastContext);

export function useToast() {
  const context = useContext(ToastContext);
  return context || defaultToastContext;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="pointer-events-auto flex items-center gap-3.5 px-4 py-3.5 rounded-2xl shadow-2xl bg-[#1E1B18] text-white border border-white/10 min-w-[300px] max-w-md font-body"
            >
              {t.type === 'success' && <CheckCircle className="text-emerald-400 shrink-0" size={20} />}
              {t.type === 'error' && <XCircle className="text-rose-400 shrink-0" size={20} />}
              {t.type === 'info' && <Info className="text-sky-400 shrink-0" size={20} />}
              
              <p className="flex-1 text-xs font-semibold text-white leading-snug">{t.message}</p>
              
              <button 
                onClick={() => removeToast(t.id)}
                className="text-white/50 hover:text-white transition-colors p-1 shrink-0 cursor-pointer"
                aria-label="Close notification"
              >
                <X size={15} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
