import { create } from 'zustand';
import { setUnauthorizedHandler, getAccessToken } from '@/services/api/apiClient';
import { socketService } from '@/services/socket/socketService';
import { clearUserQueryCache } from '@/services/query/queryClient';
import { useLocationStore } from '@/services/location/locationStore';
import { emitSessionReset } from './authEvents';
import { ApiHttpError, authService } from '../services/auth.service';
import { AuthUser, RegisterPayload } from '../types/auth.types';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  initAuth: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signUp: (payload: RegisterPayload) => Promise<string>;
  verifyOtp: (email: string, otp: string) => Promise<AuthUser>;
  resendOtp: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
  setUser: (user: AuthUser | null) => void;
}

export const useAuthStore = create<AuthState>((set) => {
  // Ensure any terminal 401 refresh failure triggers clean global logout
  setUnauthorizedHandler(async () => {
    socketService.disconnect();
    emitSessionReset();
    clearUserQueryCache();
    void useLocationStore.getState().resetOnLogout();
    await authService.clearProfileCache().catch(() => {});
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
    });
  });

  return {
    user: null,
    accessToken: null,
    isAuthenticated: false,
    isLoading: false,
    isInitialized: false,
    error: null,

    initAuth: async () => {
      try {
        set({ isLoading: true });
        const { token, refreshToken, user } = await authService.getStoredSession();

        if (token && user) {
          set({
            accessToken: token,
            user,
            isAuthenticated: true,
            isInitialized: true,
          });

          try {
            const freshUser = await authService.fetchMe();
            const latestToken = await getAccessToken();
            set({ user: freshUser, accessToken: latestToken ?? token, isAuthenticated: true });
          } catch (err: any) {
            if (err instanceof ApiHttpError && err.isUnauthorized) {
              await authService.clearSession();
              set({ accessToken: null, user: null, isAuthenticated: false });
            }
          }
        } else if (refreshToken) {
          // Recover session via single-flight refresh if access token is absent/evicted
          try {
            const refreshedToken = await authService.refreshSession();
            const freshUser = await authService.fetchMe();
            set({
              accessToken: refreshedToken,
              user: freshUser,
              isAuthenticated: true,
              isInitialized: true,
            });
          } catch {
            await authService.clearSession();
            set({
              accessToken: null,
              user: null,
              isAuthenticated: false,
              isInitialized: true,
            });
          }
        } else {
          await authService.clearProfileCache().catch(() => {});
          set({
            accessToken: null,
            user: null,
            isAuthenticated: false,
            isInitialized: true,
          });
        }
      } catch {
        set({ accessToken: null, user: null, isInitialized: true, isAuthenticated: false });
      } finally {
        set({ isLoading: false });
      }
    },

    signIn: async (email: string, password: string) => {
      try {
        set({ isLoading: true, error: null });
        const response = await authService.login(email, password);
        set({
          user: response.user,
          accessToken: response.accessToken,
          isAuthenticated: true,
          isInitialized: true,
          error: null,
        });
        void socketService.connect();
        return response.user;
      } catch (err: any) {
        const message = err?.message || 'Login failed.';
        set({ error: message });
        throw err;
      } finally {
        set({ isLoading: false });
      }
    },

    signUp: async (payload: RegisterPayload) => {
      try {
        set({ isLoading: true, error: null });
        const response = await authService.register(payload);
        return response.email;
      } catch (err: any) {
        const message = err?.message || 'Sign up failed.';
        set({ error: message });
        throw err;
      } finally {
        set({ isLoading: false });
      }
    },

    verifyOtp: async (email: string, otp: string) => {
      try {
        set({ isLoading: true, error: null });
        const response = await authService.verifyOtp(email, otp);
        set({
          user: response.user,
          accessToken: response.accessToken,
          isAuthenticated: true,
          isInitialized: true,
          error: null,
        });
        void socketService.connect();
        return response.user;
      } catch (err: any) {
        const message = err?.message || 'Verification failed.';
        set({ error: message });
        throw err;
      } finally {
        set({ isLoading: false });
      }
    },

    resendOtp: async (email: string) => {
      try {
        set({ isLoading: true, error: null });
        await authService.resendOtp(email);
      } catch (err: any) {
        const message = err?.message || 'Failed to resend code.';
        set({ error: message });
        throw err;
      } finally {
        set({ isLoading: false });
      }
    },

    signOut: async () => {
      try {
        set({ isLoading: true });
        socketService.disconnect();
        emitSessionReset();
        clearUserQueryCache();
        void useLocationStore.getState().resetOnLogout();
        await authService.logout();
      } finally {
        set({
          user: null,
          accessToken: null,
          isAuthenticated: false,
          error: null,
          isLoading: false,
        });
      }
    },

    clearError: () => set({ error: null }),
    setUser: (user) => set({ user, isAuthenticated: !!user }),
  };
});
