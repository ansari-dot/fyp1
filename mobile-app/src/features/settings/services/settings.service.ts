import { SETTINGS_USER } from '../constants/settings.constants';
import { SettingsUser } from '../types/settings.types';
import { useAuthStore } from '@/features/auth/store/auth.store';

export class SettingsService {
  /**
   * Retrieves the authenticated user profile.
   */
  public static async getUserProfile(): Promise<SettingsUser> {
    const authUser = useAuthStore.getState().user;
    if (authUser) {
      return {
        id: String(authUser.id),
        name: authUser.name,
        username: `@${authUser.email.split('@')[0]}`,
        avatar: authUser.profileImage ? { uri: authUser.profileImage } : SETTINGS_USER.avatar,
        email: authUser.email,
      };
    }
    return Promise.resolve(SETTINGS_USER);
  }

  /**
   * Performs secure logout: clears authentication token, user session, and push device link.
   */
  public static async logout(): Promise<{ success: boolean }> {
    try {
      await useAuthStore.getState().signOut();
      return { success: true };
    } catch {
      return { success: false };
    }
  }
}

