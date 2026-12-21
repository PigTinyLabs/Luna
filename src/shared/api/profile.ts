import { invokeCommand } from './bridge';
import type {
  ImportSummary,
  SessionState,
  SyncConfig,
  UpdateProfileInput,
  UserProfile,
} from '../types/domain';

export function updateProfile(input: UpdateProfileInput): Promise<UserProfile> {
  return invokeCommand<UserProfile>('update_profile', { input });
}

export function saveCustomWallpaper(dataUrl: string): Promise<UserProfile> {
  return invokeCommand<UserProfile>('save_custom_wallpaper', { dataUrl });
}

export function exportUserData(): Promise<string> {
  return invokeCommand<string>('export_user_data');
}

export function importUserData(rawJson: string): Promise<ImportSummary> {
  return invokeCommand<ImportSummary>('import_user_data', { rawJson });
}

export function getSyncConfig(): Promise<SyncConfig> {
  return invokeCommand<SyncConfig>('get_sync_config');
}

export function setSyncConfig(apiBaseUrl: string): Promise<SyncConfig> {
  return invokeCommand<SyncConfig>('set_sync_config', { apiBaseUrl });
}

export function syncNow(): Promise<SessionState> {
  return invokeCommand<SessionState>('sync_now');
}
