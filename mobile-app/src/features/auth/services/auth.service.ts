import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  apiClient,
  ApiHttpError,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  purgeLegacyAsyncStorageTokens,
  refreshAccessToken,
  setTokens,
} from '@/services/api/apiClient';
import { pushNotificationService } from '@/services/notifications/PushNotificationService';
import {
  AuthResponse,
  AuthUser,
  RegisterPayload,
  RegisterResponse,
  ResetOtpResponse,
} from '../types/auth.types';

const STORAGE_KEYS = {
  USER_PROFILE: '@rewearx_user_profile',
};

class AuthService {
  /**
   * Logs in with email & password. Tokens are persisted exclusively in SecureStore.
   */
  public async login(email: string, password: string): Promise<AuthResponse> {
    const installationId = await pushNotificationService.getInstallationId().catch(() => undefined);
    const data = await apiClient.post<AuthResponse>(
      '/auth/login',
      {
        email: email.trim().toLowerCase(),
        password,
        ...(installationId ? { installationId } : {}),
      },
      { skipAuth: true }
    );

    await this.saveSession(data.accessToken, data.refreshToken, data.user);

    try {
      await pushNotificationService.syncOnAuthLogin(data.accessToken);
    } catch (e) {
      console.warn('[AuthService] Push token sync warning:', e);
    }

    return data;
  }

  /**
   * Registers a new user and triggers email OTP delivery.
   */
  public async register(payload: RegisterPayload): Promise<RegisterResponse> {
    return apiClient.post<RegisterResponse>(
      '/auth/register',
      {
        ...payload,
        email: payload.email.trim().toLowerCase(),
      },
      { skipAuth: true }
    );
  }

  /**
   * Verifies the 6-digit registration OTP and saves session in SecureStore.
   */
  public async verifyOtp(email: string, otp: string): Promise<AuthResponse> {
    const installationId = await pushNotificationService.getInstallationId().catch(() => undefined);
    const data = await apiClient.post<AuthResponse>(
      '/auth/verify-otp',
      {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        ...(installationId ? { installationId } : {}),
      },
      { skipAuth: true }
    );

    await this.saveSession(data.accessToken, data.refreshToken, data.user);

    try {
      await pushNotificationService.syncOnAuthLogin(data.accessToken);
    } catch (e) {
      console.warn('[AuthService] Push token sync warning:', e);
    }

    return data;
  }

  /**
   * Resends the 6-digit registration OTP.
   */
  public async resendOtp(email: string): Promise<void> {
    await apiClient.post<void>(
      '/auth/resend-otp',
      { email: email.trim().toLowerCase() },
      { skipAuth: true }
    );
  }

  /**
   * Requests a password reset OTP.
   */
  public async forgotPassword(email: string): Promise<void> {
    await apiClient.post<void>(
      '/auth/forgot-password',
      { email: email.trim().toLowerCase() },
      { skipAuth: true }
    );
  }

  /**
   * Verifies password reset OTP and receives reset token.
   */
  public async verifyResetOtp(email: string, otp: string): Promise<ResetOtpResponse> {
    return apiClient.post<ResetOtpResponse>(
      '/auth/verify-reset-otp',
      {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      },
      { skipAuth: true }
    );
  }

  /**
   * Resets password with verified reset token.
   */
  public async resetPassword(token: string, password: string): Promise<void> {
    await apiClient.post<void>('/auth/reset-password', { token, password }, { skipAuth: true });
  }

  /**
   * Fetches current authenticated user profile from backend using apiClient (auto-refresh on 401).
   */
  public async fetchMe(): Promise<AuthUser> {
    const user = await apiClient.get<AuthUser>('/auth/me');
    await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(user));
    return user;
  }

  /**
   * Refreshes access token through single-flight apiClient lock and returns fresh accessToken.
   */
  public async refreshSession(): Promise<string> {
    return refreshAccessToken();
  }

  /**
   * Logs out user, unlinks device push registration, revokes server session, and purges storage.
   */
  public async logout(): Promise<void> {
    const [accessToken, refreshToken] = await Promise.all([
      getAccessToken(),
      getRefreshToken(),
    ]);

    try {
      await pushNotificationService.syncOnAuthLogout(accessToken || undefined);
    } catch (e) {
      console.warn('[AuthService] Push notification logout sync error:', e);
    }

    if (accessToken || refreshToken) {
      try {
        const installationId = await pushNotificationService.getInstallationId().catch(() => undefined);
        await apiClient.post<void>(
          '/auth/logout',
          {
            ...(refreshToken ? { refreshToken } : {}),
            ...(installationId ? { installationId } : {}),
          },
          { retryOnUnauthorized: false }
        );
      } catch {
        /* ignore network failure on logout; local session will still be purged */
      }
    }

    await this.clearSession();
  }

  /**
   * Retrieves stored session from SecureStore (tokens) and AsyncStorage (non-secret profile cache).
   * Purges any legacy unencrypted tokens that older builds may have placed in AsyncStorage.
   */
  public async getStoredSession(): Promise<{
    token: string | null;
    refreshToken: string | null;
    user: AuthUser | null;
  }> {
    try {
      await purgeLegacyAsyncStorageTokens().catch(() => {});
      const [token, refreshToken, userRaw] = await Promise.all([
        getAccessToken(),
        getRefreshToken(),
        AsyncStorage.getItem(STORAGE_KEYS.USER_PROFILE),
      ]);

      const user = userRaw ? JSON.parse(userRaw) : null;
      return { token, refreshToken, user };
    } catch {
      return { token: null, refreshToken: null, user: null };
    }
  }

  /**
   * Persists tokens in SecureStore and non-secret profile metadata in AsyncStorage.
   */
  public async saveSession(accessToken: string, refreshToken?: string, user?: AuthUser): Promise<void> {
    await setTokens(accessToken, refreshToken);
    if (user) {
      await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(user));
    }
  }

  /**
   * Clears profile cache without deleting SecureStore (used if tokens were already cleared by apiClient).
   */
  public async clearProfileCache(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
  }

  /**
   * Clears all tokens from SecureStore and profile cache from AsyncStorage.
   */
  public async clearSession(): Promise<void> {
    await Promise.all([clearTokens(), AsyncStorage.removeItem(STORAGE_KEYS.USER_PROFILE)]);
  }
}

export { ApiHttpError };
export const authService = new AuthService();
