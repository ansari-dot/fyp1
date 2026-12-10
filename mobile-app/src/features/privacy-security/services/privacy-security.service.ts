import { apiClient } from '@/services/api/apiClient';
import { PrivacySettingsState } from '../types/privacy-security.types';

export interface ActiveSessionInfo {
  id: string;
  installationId?: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  isCurrent: boolean;
}

export class PrivacySecurityService {
  public static async getSettings(): Promise<PrivacySettingsState> {
    const res = await apiClient.get<{
      isProfilePublic: boolean;
      showDistance: boolean;
      readReceipts: boolean;
    }>('/users/me/privacy');
    return {
      isProfilePublic: Boolean(res?.isProfilePublic ?? true),
      showDistance: Boolean(res?.showDistance ?? true),
      readReceipts: Boolean(res?.readReceipts ?? true),
      twoFactorEnabled: false,
    };
  }

  public static async updateSettings(
    settings: Partial<PrivacySettingsState>
  ): Promise<PrivacySettingsState> {
    const payload: Record<string, boolean> = {};
    if (settings.isProfilePublic !== undefined) payload.isProfilePublic = settings.isProfilePublic;
    if (settings.showDistance !== undefined) payload.showDistance = settings.showDistance;
    if (settings.readReceipts !== undefined) payload.readReceipts = settings.readReceipts;

    const updated = await apiClient.put<{
      isProfilePublic: boolean;
      showDistance: boolean;
      readReceipts: boolean;
    }>('/users/me/privacy', payload);

    return {
      isProfilePublic: Boolean(updated?.isProfilePublic ?? true),
      showDistance: Boolean(updated?.showDistance ?? true),
      readReceipts: Boolean(updated?.readReceipts ?? true),
      twoFactorEnabled: false,
    };
  }

  public static async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await apiClient.post('/auth/change-password', { currentPassword, newPassword });
  }

  public static async deleteAccount(password?: string): Promise<void> {
    await apiClient.request('/users/me', {
      method: 'DELETE',
      body: password ? { password } : {},
    });
  }

  public static async getActiveSessions(): Promise<ActiveSessionInfo[]> {
    const rows = await apiClient.get<ActiveSessionInfo[]>('/auth/sessions');
    return Array.isArray(rows) ? rows : [];
  }

  public static async revokeSession(sessionId: string): Promise<void> {
    await apiClient.delete(`/auth/sessions/${sessionId}`);
  }
}
