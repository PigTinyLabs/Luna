import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  getSessionState,
  loginUser,
  logoutUser,
  registerUser,
} from '../api/auth';
import { syncNow } from '../api/profile';
import type { AppErrorShape } from '../errors/errorCode';
import { normalizeError } from '../errors/errorCode';
import type { LocaleCode, SyncConfig, UserProfile } from '../types/domain';
import { AuthContext, DEFAULT_SYNC } from './authContextInstance';
import { useI18n } from './useI18n';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setLocale } = useI18n();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(DEFAULT_SYNC);
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState<AppErrorShape | null>(null);
  const [usePartnerDataState, setUsePartnerDataState] = useState(false);

  const applySession = useCallback(
    (session: { currentUser: UserProfile | null; sync: SyncConfig }) => {
      setCurrentUser(session.currentUser);
      setSyncConfig(session.sync);
      if (session.currentUser?.locale) {
        setLocale(session.currentUser.locale);
      }
    },
    [setLocale]
  );

  const refreshSession = useCallback(async () => {
    try {
      const session = await getSessionState();
      applySession(session);
      setStartupError(null);
      if (session.currentUser && session.sync.isCloudAuthenticated && session.sync.apiBaseUrl) {
        syncNow()
          .then((syncedSession) => {
            applySession(syncedSession);
          })
          .catch(() => {});
      }
    } catch (err) {
      setStartupError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    let active = true;
    getSessionState()
      .then((session) => {
        if (!active) return;
        applySession(session);
        setStartupError(null);
        if (session.currentUser && session.sync.isCloudAuthenticated && session.sync.apiBaseUrl) {
          void syncNow()
            .then((syncedSession) => {
              if (active) applySession(syncedSession);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (active) setStartupError(normalizeError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await loginUser(email, password);
      applySession(session);
    },
    [applySession]
  );

  const register = useCallback(
    async (email: string, password: string, locale: LocaleCode) => {
      const session = await registerUser(email, password, locale);
      applySession(session);
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    const session = await logoutUser();
    setUsePartnerDataState(false);
    applySession(session);
  }, [applySession]);

  const isMale = currentUser?.gender === 'male';
  const partnerIsMale = currentUser?.partnerGender === 'male';
  const usePartnerData = isMale ? true : partnerIsMale ? false : usePartnerDataState;
  const viewingUserId =
    usePartnerData && currentUser?.partnerId
      ? currentUser.partnerId
      : currentUser?.id || '';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        syncConfig,
        loading,
        startupError,
        usePartnerData,
        setUsePartnerData: setUsePartnerDataState,
        viewingUserId,
        refreshSession,
        login,
        register,
        logout,
        setProfileDirect: (profile) => {
          setCurrentUser(profile);
          setLocale(profile.locale);
        },
        setSyncDirect: setSyncConfig,
      }}
    >
      {!loading && children}
    </AuthContext.Provider>
  );
}
