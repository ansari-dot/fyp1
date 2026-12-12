import { ReactNode, useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { AnimatePresence, motion } from 'motion/react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { PendingReportsProvider } from '../contexts/PendingReportsContext';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [location] = useLocation();

  // Close the mobile drawer on navigation and on Escape.
  useEffect(() => setDrawerOpen(false), [location]);
  useEffect(() => {
    if (!drawerOpen) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [drawerOpen]);

  return (
    <PendingReportsProvider>
      <div className="min-h-screen flex bg-background text-primary font-body">
        <aside className="hidden lg:block w-60 h-screen sticky top-0 shrink-0">
          <Sidebar />
        </aside>

        <AnimatePresence>
          {drawerOpen && (
            <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Navigation menu">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="absolute inset-0 bg-primary/40"
                onClick={() => setDrawerOpen(false)}
              />
              <motion.aside
                initial={{ x: -260 }}
                animate={{ x: 0 }}
                exit={{ x: -260 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="absolute inset-y-0 left-0 w-64 shadow-xl"
              >
                <Sidebar onNavigate={() => setDrawerOpen(false)} />
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar onOpenMenu={() => setDrawerOpen(true)} />
          <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">{children}</main>
        </div>
      </div>
    </PendingReportsProvider>
  );
}
