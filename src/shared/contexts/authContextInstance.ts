import { createContext } from 'react';
import type { AppErrorShape } from '../errors/errorCode';
import type { LocaleCode, SyncConfig, UserProfile } from '../types/domain';

export interface AuthContextValue {
  currentUser: UserProfile | null;
  syncConfig: SyncConfig;
  loading: boolean;
  startupError: AppErrorShape | null;
  usePartnerData: boolean;
  setUsePartnerData: (value: boolean) => void;
  viewingUserId: string;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, locale: LocaleCode) => Promise<void>;
  logout: () => Promise<void>;
  setProfileDirect: (profile: UserProfile) => void;
  setSyncDirect: (sync: SyncConfig) => void;
}

export const DEFAULT_SYNC: SyncConfig = {
  apiBaseUrl: '',
  lastSyncAt: 0,
  pendingCount: 0,
  isCloudAuthenticated: false,
};

export const AuthContext = createContext<AuthContextValue>({
  currentUser: null,
  syncConfig: DEFAULT_SYNC,
  loading: true,
  startupError: null,
  usePartnerData: false,
  setUsePartnerData: () => {},
  viewingUserId: '',
  refreshSession: async () => {},
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  setProfileDirect: () => {},
  setSyncDirect: () => {},
});
