import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { adminApi } from '../lib/api/admin';

/**
 * Pending-report count shown in the sidebar and header. Polls /admin/stats
 * every 30 s (as before), but once for the whole shell instead of per component.
 */
const Ctx = createContext(0);

export function PendingReportsProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(0);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      adminApi
        .stats()
        .then((s) => mounted && setPending(s.reports.pending))
        .catch(() => undefined);
    };
    refresh();
    const id = setInterval(refresh, 30000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  return <Ctx.Provider value={pending}>{children}</Ctx.Provider>;
}

export const usePendingReports = () => useContext(Ctx);
