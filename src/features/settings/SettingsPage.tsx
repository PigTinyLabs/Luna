import { UploadCloud } from 'lucide-react';
import { useState } from 'react';
import { changePassword } from '../../shared/api/auth';
import { linkPartner, unlinkPartner } from '../../shared/api/partner';
import {
  exportUserData,
  importUserData,
  saveCustomWallpaper,
  setSyncConfig,
  syncNow,
  updateProfile,
} from '../../shared/api/profile';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { ErrorBanner } from '../../shared/components/ErrorBanner';
import { useAuth } from '../../shared/contexts/useAuth';
import { useI18n } from '../../shared/contexts/useI18n';
import type { AppErrorShape } from '../../shared/errors/errorCode';
import { createAppError, normalizeError } from '../../shared/errors/errorCode';
import type { Gender, LocaleCode } from '../../shared/types/domain';

const PRESET_BGS = [
  { key: 'settings.presetDefault', value: '' },
  { key: 'settings.presetLuna', value: 'linear-gradient(to bottom, #192a56, #273c75)' },
  { key: 'settings.presetSunset', value: 'linear-gradient(to bottom, #f8a5c2, #f5cd79)' },
  { key: 'settings.presetForest', value: 'linear-gradient(to bottom, #130f40, #30336b)' },
];

const ICONS = ['🩸', '🐷', '🌸', '🌙', '🔴', '💧', '🧸'];

export function SettingsPage() {
  const { currentUser, syncConfig, logout, setProfileDirect, setSyncDirect } =
    useAuth();
  const { t, locale, setLocale } = useI18n();

  const [partnerCode, setPartnerCode] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [linking, setLinking] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState(false);
  const [editingPartnerName, setEditingPartnerName] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [copied, setCopied] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [avgCycleDraft, setAvgCycleDraft] = useState<number | null>(null);
  const [avgPeriodDraft, setAvgPeriodDraft] = useState<number | null>(null);
  const [apiBaseUrlDraft, setApiBaseUrlDraft] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [error, setError] = useState<AppErrorShape | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const avgCycle = avgCycleDraft ?? currentUser?.averageCycleLength ?? 28;
  const avgPeriod = avgPeriodDraft ?? currentUser?.averagePeriodLength ?? 5;
  const apiBaseUrl = apiBaseUrlDraft ?? syncConfig.apiBaseUrl;

  const showError = (err: unknown) => {
    setSuccess(null);
    setError(normalizeError(err));
  };

  const showSuccess = (msg: string) => {
    setError(null);
    setSuccess(msg);
  };

  const handleChangePassword = async () => {
    setChangingPassword(true);
    try {
      await changePassword(newPassword);
      setNewPassword('');
      showSuccess(t('settings.passwordUpdated'));
    } catch (err) {
      showError(err);
    } finally {
      setChangingPassword(false);
    }
  };

  const handleCopyCode = () => {
    if (currentUser?.id) {
      void navigator.clipboard.writeText(currentUser.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleLinkPartner = async () => {
    if (!partnerCode.trim()) return;
    setLinking(true);
    try {
      const updated = await linkPartner(partnerCode.trim(), partnerName.trim() || undefined);
      setProfileDirect(updated);
      setPartnerCode('');
      setPartnerName('');
      showSuccess(t('settings.partnerLinkedAlert'));
    } catch (err) {
      showError(err);
    } finally {
      setLinking(false);
    }
  };

  const handleUnlinkPartner = async () => {
    setLinking(true);
    try {
      const updated = await unlinkPartner();
      setProfileDirect(updated);
      setShowUnlinkConfirm(false);
      showSuccess(t('settings.partnerUnlinkedAlert'));
    } catch (err) {
      showError(err);
    } finally {
      setLinking(false);
    }
  };

  const handleUpdateDefaults = async () => {
    try {
      const updated = await updateProfile({
        averageCycleLength: Number(avgCycle),
        averagePeriodLength: Number(avgPeriod),
      });
      setProfileDirect(updated);
      setAvgCycleDraft(null);
      setAvgPeriodDraft(null);
      showSuccess(t('settings.defaultsSaved'));
    } catch (err) {
      showError(err);
    }
  };

  const handleUpdateTheme = async (bg: string, icon: string) => {
    setSavingTheme(true);
    try {
      const updated = await updateProfile({ themeBackground: bg, periodIcon: icon });
      setProfileDirect(updated);
    } catch (err) {
      showError(err);
    } finally {
      setSavingTheme(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showError(createAppError('SETTINGS_002'));
      return;
    }
    setUploadingImage(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const dataUrl = String(event.target?.result || '');
        const updated = await saveCustomWallpaper(dataUrl);
        setProfileDirect(updated);
      } catch (err) {
        showError(err);
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLanguageChange = async (nextLocale: LocaleCode) => {
    setLocale(nextLocale);
    try {
      const updated = await updateProfile({ locale: nextLocale });
      setProfileDirect(updated);
    } catch (err) {
      showError(err);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      if (apiBaseUrl.trim() !== syncConfig.apiBaseUrl) {
        const cfg = await setSyncConfig(apiBaseUrl.trim());
        setSyncDirect(cfg);
      }
      const syncedSession = await syncNow();
      setSyncDirect(syncedSession.sync);
      if (syncedSession.currentUser) {
        setProfileDirect(syncedSession.currentUser);
      }
      setApiBaseUrlDraft(null);
      showSuccess(t('settings.syncSuccess'));
    } catch (err) {
      showError(err);
    } finally {
      setSyncing(false);
    }
  };

  const handleExport = async () => {
    try {
      const jsonText = await exportUserData();
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `luna-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showError(err);
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = String(event.target?.result || '');
        const summary = await importUserData(text);
        showSuccess(
          t('settings.importSuccess', {
            cycles: summary.cyclesImported,
            logs: summary.dailyLogsImported,
          })
        );
      } catch (err) {
        showError(err);
      }
    };
    reader.readAsText(file);
  };

  return (
    <>
      <div className="animate-fade-in">
        <ErrorBanner
          error={error}
          successMessage={success}
          onDismiss={() => {
            setError(null);
            setSuccess(null);
          }}
        />

        <h1>{t('settings.title')}</h1>

        <div className="card">
          <h2>{t('settings.accountTitle')}</h2>
          <p style={{ marginBottom: '16px' }}>
            <strong>{t('settings.emailLabel')}</strong> {currentUser?.email}
          </p>

          <div
            style={{
              marginBottom: '20px',
              padding: '16px',
              border: '1px solid var(--border)',
              borderRadius: '8px',
            }}
          >
            <h3 style={{ fontSize: '1rem', marginBottom: '12px' }}>
              {t('settings.changePasswordTitle')}
            </h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="password"
                placeholder={t('settings.newPasswordPlaceholder')}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ flex: 1, minWidth: '180px', padding: '10px', borderRadius: '8px' }}
              />
              <button
                type="button"
                className="btn-primary"
                style={{ width: 'auto' }}
                onClick={handleChangePassword}
                disabled={changingPassword || !newPassword}
              >
                {changingPassword ? t('common.processing') : t('settings.updatePasswordBtn')}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
            <label style={{ fontWeight: 600 }}>{t('settings.genderLabel')}</label>
            <select
              value={currentUser?.gender || 'female'}
              onChange={async (e) => {
                try {
                  const updated = await updateProfile({ gender: e.target.value as Gender });
                  setProfileDirect(updated);
                } catch (err) {
                  showError(err);
                }
              }}
              style={{ padding: '8px', borderRadius: '8px', flex: 1 }}
            >
              <option value="female">{t('settings.genderFemale')}</option>
              <option value="male">{t('settings.genderMale')}</option>
            </select>
          </div>

          <p style={{ fontSize: '0.85rem', marginBottom: '16px' }}>
            {currentUser?.gender === 'male'
              ? t('settings.genderHintMale')
              : t('settings.genderHintFemale')}
          </p>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => void logout()}
            style={{
              width: '100%',
              color: '#d63031',
              border: '1px solid #d63031',
              background: 'transparent',
            }}
          >
            {t('settings.logoutBtn')}
          </button>
        </div>

        <div className="card">
          <h2>{t('settings.cycleDefaultsTitle')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px' }}>
                {t('settings.avgCycleInput')}
              </label>
              <input
                type="number"
                min={18}
                max={60}
                value={avgCycle}
                onChange={(e) => setAvgCycleDraft(Number(e.target.value))}
                style={{ width: '100%', padding: '10px', borderRadius: '8px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px' }}>
                {t('settings.avgPeriodInput')}
              </label>
              <input
                type="number"
                min={2}
                max={10}
                value={avgPeriod}
                onChange={(e) => setAvgPeriodDraft(Number(e.target.value))}
                style={{ width: '100%', padding: '10px', borderRadius: '8px' }}
              />
            </div>
          </div>
          <button type="button" className="btn-primary" onClick={handleUpdateDefaults}>
            {t('common.save')}
          </button>
        </div>

        <div className="card">
          <h2>{t('settings.languageTitle')}</h2>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-secondary"
              style={{
                flex: 1,
                background: locale === 'vi' ? 'var(--primary)' : 'var(--border)',
                color: locale === 'vi' ? 'white' : 'var(--text-main)',
              }}
              onClick={() => void handleLanguageChange('vi')}
            >
              {t('settings.languageVi')}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{
                flex: 1,
                background: locale === 'en' ? 'var(--primary)' : 'var(--border)',
                color: locale === 'en' ? 'white' : 'var(--text-main)',
              }}
              onClick={() => void handleLanguageChange('en')}
            >
              {t('settings.languageEn')}
            </button>
          </div>
        </div>

        <div className="card">
          <h2>{t('settings.partnerTitle')}</h2>
          <p style={{ marginBottom: '8px' }}>{t('settings.partnerShareHint')}</p>
          <div
            onClick={handleCopyCode}
            title={t('common.copyHint')}
            style={{
              background: 'var(--border)',
              padding: '12px',
              borderRadius: '8px',
              textAlign: 'center',
              fontWeight: 'bold',
              letterSpacing: '1px',
              marginBottom: '16px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {copied ? (
              <span style={{ color: 'var(--primary)', letterSpacing: 'normal' }}>
                {t('common.copied')}
              </span>
            ) : (
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: '240px',
                }}
              >
                {currentUser?.id}
              </span>
            )}
          </div>

          {currentUser?.partnerId ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                background: 'rgba(46, 204, 113, 0.15)',
                padding: '20px',
                borderRadius: '16px',
                border: '1px solid rgba(46, 204, 113, 0.4)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        background: '#27ae60',
                        boxShadow: '0 0 8px #27ae60',
                      }}
                    />
                    <h3 style={{ color: '#27ae60', fontWeight: 700, margin: 0, fontSize: '1.05rem' }}>
                      {t('settings.partnerConnected')}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowUnlinkConfirm(true)}
                    className="btn-secondary"
                    style={{
                      padding: '6px 12px',
                      fontSize: '0.75rem',
                      color: 'var(--danger)',
                      border: '1px solid var(--danger)',
                      borderRadius: '12px',
                      background: 'transparent',
                    }}
                    disabled={linking}
                  >
                    {t('settings.partnerUnlinkBtn')}
                  </button>
                </div>
                <p style={{ margin: '0 0 0 18px', fontSize: '0.85rem' }}>
                  {t('settings.partnerCodeLabel')}{' '}
                  <span
                    style={{
                      fontFamily: 'monospace',
                      background: 'var(--surface)',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      color: 'var(--text-main)',
                    }}
                  >
                    {currentUser.partnerId.substring(0, 8)}...
                  </span>
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  paddingTop: '16px',
                  borderTop: '1px dashed rgba(46, 204, 113, 0.3)',
                }}
              >
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {t('settings.partnerDisplayNameLabel')}
                </label>
                {editingPartnerName ? (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      value={newPartnerName}
                      onChange={(e) => setNewPartnerName(e.target.value)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid var(--primary)',
                        flex: 1,
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.8rem', width: 'auto' }}
                      onClick={async () => {
                        try {
                          const updated = await updateProfile({ partnerName: newPartnerName.trim() });
                          setProfileDirect(updated);
                          setEditingPartnerName(false);
                        } catch (err) {
                          showError(err);
                        }
                      }}
                    >
                      {t('common.save')}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      onClick={() => setEditingPartnerName(false)}
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontWeight: 'bold' }}>
                      {currentUser.partnerName || t('partner.defaultName')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPartnerName(currentUser.partnerName || '');
                        setEditingPartnerName(true);
                      }}
                      style={{ color: 'var(--primary)', fontSize: '0.85rem', textDecoration: 'underline' }}
                    >
                      {t('settings.partnerRenameBtn')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                type="text"
                placeholder={t('settings.partnerNamePlaceholder')}
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                style={{ padding: '10px', borderRadius: '8px' }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  placeholder={t('settings.partnerCodePlaceholder')}
                  value={partnerCode}
                  onChange={(e) => setPartnerCode(e.target.value)}
                  style={{ flex: 1, padding: '10px', borderRadius: '8px' }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleLinkPartner}
                  disabled={linking}
                >
                  {linking ? t('settings.partnerConnecting') : t('settings.partnerConnectBtn')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h2>{t('settings.themeTitle')}</h2>
          <div style={{ marginBottom: '20px' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '8px' }}>{t('settings.wallpaperTitle')}</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              {PRESET_BGS.map((bg) => (
                <button
                  type="button"
                  key={bg.key}
                  onClick={() =>
                    void handleUpdateTheme(bg.value, currentUser?.periodIcon || '🩸')
                  }
                  style={{
                    padding: '8px 12px',
                    borderRadius: '20px',
                    border:
                      currentUser?.themeBackground === bg.value
                        ? '2px solid var(--primary)'
                        : '1px solid var(--border)',
                    background: bg.value || 'var(--surface)',
                    color: bg.value ? '#fff' : 'inherit',
                  }}
                >
                  {t(bg.key)}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <input
                type="file"
                id="bg-upload"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageUpload}
                style={{ display: 'none' }}
                disabled={uploadingImage || savingTheme}
              />
              <label
                htmlFor="bg-upload"
                className="btn-secondary"
                style={{
                  flex: 1,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: uploadingImage || savingTheme ? 'not-allowed' : 'pointer',
                  opacity: uploadingImage || savingTheme ? 0.7 : 1,
                }}
              >
                <UploadCloud size={20} />
                {uploadingImage
                  ? t('settings.uploadingWallpaper')
                  : t('settings.uploadWallpaperBtn')}
              </label>
            </div>
          </div>

          <div>
            <h3 style={{ fontSize: '1rem', marginBottom: '8px' }}>{t('settings.periodIconTitle')}</h3>
            <div style={{ display: 'flex', gap: '12px', fontSize: '1.5rem', flexWrap: 'wrap' }}>
              {ICONS.map((icon) => (
                <button
                  type="button"
                  key={icon}
                  onClick={() =>
                    void handleUpdateTheme(currentUser?.themeBackground || '', icon)
                  }
                  style={{
                    opacity: (currentUser?.periodIcon || '🩸') === icon ? 1 : 0.4,
                    transform: (currentUser?.periodIcon || '🩸') === icon ? 'scale(1.3)' : 'none',
                    transition: 'all 0.2s',
                  }}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <h2>{t('settings.syncTitle')}</h2>
          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px' }}>
            {t('settings.syncUrlLabel')}
          </label>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <input
              type="url"
              placeholder={t('settings.syncUrlPlaceholder')}
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrlDraft(e.target.value)}
              style={{ flex: 1, padding: '10px', borderRadius: '8px' }}
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={handleSyncNow}
              disabled={syncing}
            >
              {syncing ? t('common.processing') : t('settings.syncNowBtn')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ flex: 1 }}
              onClick={() => void handleExport()}
            >
              {t('settings.exportJsonBtn')}
            </button>
            <input
              type="file"
              id="import-json"
              accept="application/json"
              onChange={handleImport}
              style={{ display: 'none' }}
            />
            <label
              htmlFor="import-json"
              className="btn-secondary"
              style={{ flex: 1, textAlign: 'center', cursor: 'pointer' }}
            >
              {t('settings.importJsonBtn')}
            </label>
          </div>
        </div>

        <div className="card">
          <h2>{t('settings.appInfoTitle')}</h2>
          <p>{t('common.version', { version: '1.0.0' })}</p>
          <p>{t('common.copyright')}</p>
        </div>
      </div>

      <ConfirmDialog
        open={showUnlinkConfirm}
        title={t('settings.unlinkConfirmTitle')}
        description={t('settings.unlinkConfirmDesc')}
        confirmLabel={linking ? t('settings.unlinkingBtn') : t('settings.partnerUnlinkBtn')}
        danger
        busy={linking}
        onConfirm={() => void handleUnlinkPartner()}
        onCancel={() => setShowUnlinkConfirm(false)}
      />
    </>
  );
}
