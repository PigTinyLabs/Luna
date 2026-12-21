import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { setSyncConfig } from '../../shared/api/profile';
import { ErrorBanner } from '../../shared/components/ErrorBanner';
import { useAuth } from '../../shared/contexts/useAuth';
import { useI18n } from '../../shared/contexts/useI18n';
import type { AppErrorShape } from '../../shared/errors/errorCode';
import { normalizeError } from '../../shared/errors/errorCode';

export function AuthPage() {
  const { login, register, syncConfig, refreshSession } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apiUrl, setApiUrl] = useState(syncConfig.apiBaseUrl);
  const [showSyncField, setShowSyncField] = useState(false);
  const [error, setError] = useState<AppErrorShape | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (apiUrl.trim() !== syncConfig.apiBaseUrl) {
        await setSyncConfig(apiUrl.trim());
        await refreshSession();
      }
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password, locale);
      }
      navigate('/');
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="animate-fade-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        minHeight: '85vh',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '12px' }}>
        <button
          type="button"
          className="btn-secondary"
          style={{
            padding: '6px 12px',
            fontSize: '0.8rem',
            background: locale === 'vi' ? 'var(--primary)' : 'var(--border)',
            color: locale === 'vi' ? '#fff' : 'var(--text-main)',
          }}
          onClick={() => setLocale('vi')}
        >
          VI
        </button>
        <button
          type="button"
          className="btn-secondary"
          style={{
            padding: '6px 12px',
            fontSize: '0.8rem',
            background: locale === 'en' ? 'var(--primary)' : 'var(--border)',
            color: locale === 'en' ? '#fff' : 'var(--text-main)',
          }}
          onClick={() => setLocale('en')}
        >
          EN
        </button>
      </div>

      <div style={{ textAlign: 'center', marginBottom: '28px' }}>
        <h1
          style={{
            fontSize: '2.8rem',
            color: 'var(--primary)',
            marginBottom: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
          }}
        >
          🌙 {t('common.appName')}
        </h1>
        <p>{t('auth.subtitle')}</p>
      </div>

      <div className="card">
        <h2 style={{ textAlign: 'center', marginBottom: '20px' }}>
          {isLogin ? t('auth.loginTitle') : t('auth.registerTitle')}
        </h2>

        <ErrorBanner error={error} onDismiss={() => setError(null)} />

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '6px', fontWeight: 500 }}>
              {t('auth.email')}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '8px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '6px', fontWeight: 500 }}>
              {t('auth.password')}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '8px' }}
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowSyncField(!showSyncField)}
              style={{
                fontSize: '0.82rem',
                color: 'var(--primary)',
                textDecoration: 'underline',
                padding: 0,
              }}
            >
              {t('settings.syncUrlLabel')}
            </button>
            {showSyncField && (
              <input
                type="url"
                placeholder={t('settings.syncUrlPlaceholder')}
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', marginTop: '8px' }}
              />
            )}
          </div>

          <button
            className="btn-primary"
            type="submit"
            disabled={loading || !email || !password}
            style={{ width: '100%', padding: '14px', fontSize: '1.05rem' }}
          >
            {loading
              ? t('common.processing')
              : isLogin
                ? t('auth.loginAction')
                : t('auth.registerAction')}
          </button>
        </form>

        <p style={{ fontSize: '0.8rem', marginTop: '14px', textAlign: 'center' }}>
          {t('auth.offlineModeNote')}
        </p>

        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', background: 'transparent', border: '1px solid var(--border)' }}
            onClick={() => {
              setIsLogin(!isLogin);
              setError(null);
            }}
          >
            {isLogin ? t('auth.switchToRegister') : t('auth.switchToLogin')}
          </button>
        </div>
      </div>
    </div>
  );
}
