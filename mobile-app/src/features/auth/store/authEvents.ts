type SessionResetListener = () => void;

const sessionResetListeners = new Set<SessionResetListener>();

export function registerSessionResetListener(listener: SessionResetListener): () => void {
  sessionResetListeners.add(listener);
  return () => {
    sessionResetListeners.delete(listener);
  };
}

export function emitSessionReset(): void {
  for (const listener of sessionResetListeners) {
    try {
      listener();
    } catch {
      // ignore reset errors
    }
  }
}
