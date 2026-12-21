import { useEffect, useState } from 'react';
import { getAllDailyLogs, getDailyLog, saveDailyLog } from '../../shared/api/dailyLog';
import { ErrorBanner } from '../../shared/components/ErrorBanner';
import { PartnerToggle } from '../../shared/components/PartnerToggle';
import { useAuth } from '../../shared/contexts/useAuth';
import { useI18n } from '../../shared/contexts/useI18n';
import type { AppErrorShape } from '../../shared/errors/errorCode';
import { normalizeError } from '../../shared/errors/errorCode';
import { formatIsoDateDisplay, resolveOptionLabel, toLocalIsoDate } from '../../shared/i18n';
import type { BleedingLevel, DailyLogRecord, DischargeLevel } from '../../shared/types/domain';
import { LogCalendar } from './components/LogCalendar';

const BLEEDING_LEVELS: BleedingLevel[] = ['light', 'medium', 'heavy'];
const DISCHARGE_LEVELS: DischargeLevel[] = ['none', 'light', 'creamy', 'eggwhite', 'heavy'];
const SYMPTOM_KEYS = [
  'abdominalPain',
  'cramps',
  'backPain',
  'headache',
  'bloating',
  'acne',
  'fatigue',
  'breastTenderness',
  'cravings',
];
const MOOD_KEYS = [
  'happy',
  'affectionate',
  'excited',
  'calm',
  'sad',
  'irritable',
  'anxious',
  'depressed',
  'stressed',
];

export function LogPage() {
  const { currentUser, viewingUserId, usePartnerData } = useAuth();
  const { t, locale } = useI18n();
  const [date, setDate] = useState(() => toLocalIsoDate(new Date()));
  const [bleeding, setBleeding] = useState<BleedingLevel | null>(null);
  const [discharge, setDischarge] = useState<DischargeLevel | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [allLogs, setAllLogs] = useState<DailyLogRecord[]>([]);
  const [error, setError] = useState<AppErrorShape | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isReadOnly = currentUser?.gender === 'male' || usePartnerData;
  const partnerName = currentUser?.partnerName || t('partner.defaultName');

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      if (!viewingUserId) return;
      try {
        const logs = await getAllDailyLogs(viewingUserId);
        if (active) setAllLogs(logs);
      } catch (err) {
        if (active) setError(normalizeError(err));
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [viewingUserId]);

  useEffect(() => {
    let active = true;
    const loadDay = async () => {
      if (!viewingUserId) return;
      try {
        const log = await getDailyLog(date, viewingUserId);
        if (!active) return;
        if (log) {
          setBleeding(log.bleeding);
          setDischarge(log.discharge);
          setSymptoms(log.symptoms);
          setMoods(log.moods);
          setNotes(log.notes);
        } else {
          setBleeding(null);
          setDischarge(null);
          setSymptoms([]);
          setMoods([]);
          setNotes('');
        }
      } catch (err) {
        if (active) setError(normalizeError(err));
      }
    };
    void loadDay();
    return () => {
      active = false;
    };
  }, [date, viewingUserId]);

  const toggleItem = (list: string[], setter: (val: string[]) => void, key: string) => {
    if (list.includes(key)) {
      setter(list.filter((item) => item !== key));
    } else {
      setter([...list, key]);
    }
  };

  const handleSave = async () => {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const saved = await saveDailyLog({
        logDate: date,
        bleeding,
        discharge,
        symptoms,
        moods,
        notes,
      });
      setAllLogs((prev) => {
        const idx = prev.findIndex((item) => item.logDate === date);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      setSuccess(t('log.savedNotice'));
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setSaving(false);
    }
  };

  const chipStyle = (active: boolean, color = 'var(--primary)') => ({
    padding: '8px 14px',
    borderRadius: '20px',
    border: `2px solid ${active ? color : 'var(--border)'}`,
    background: active ? color : 'transparent',
    color: active ? 'white' : 'var(--text-main)',
    fontSize: '0.85rem',
    fontWeight: active ? '600' : '400',
    transition: 'all 0.2s',
  });

  return (
    <div className="animate-fade-in">
      <PartnerToggle />
      <ErrorBanner
        error={error}
        successMessage={success}
        onDismiss={() => {
          setError(null);
          setSuccess(null);
        }}
      />

      <h1>
        {t('log.title')} {isReadOnly ? t('partner.viewLabel', { name: partnerName }) : ''}
      </h1>

      <div style={{ marginBottom: '24px' }}>
        <LogCalendar value={date} onChange={setDate} logs={allLogs} />
      </div>

      {isReadOnly ? (
        <div className="card">
          <h2 style={{ marginBottom: '16px' }}>
            {t('log.detailDate', { date: formatIsoDateDisplay(date, locale) })}
          </h2>
          {!bleeding && !discharge && symptoms.length === 0 && moods.length === 0 && !notes ? (
            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', padding: '20px' }}>
              {t('partner.emptyLog')}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {bleeding && (
                <div>
                  <span style={{ fontWeight: 600 }}>🩸 {t('log.bleedingTitle')}: </span>
                  <span style={{ color: 'var(--primary)' }}>{t(`log.bleeding.${bleeding}`)}</span>
                </div>
              )}
              {discharge && (
                <div>
                  <span style={{ fontWeight: 600 }}>💧 {t('log.dischargeTitle')}: </span>
                  <span style={{ color: 'var(--secondary)' }}>
                    {t(`log.discharge.${discharge}`)}
                  </span>
                </div>
              )}
              {symptoms.length > 0 && (
                <div>
                  <span style={{ fontWeight: 600 }}>🤕 {t('log.symptomsTitle')}: </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                    {symptoms.map((sym) => (
                      <span
                        key={sym}
                        style={{
                          padding: '4px 10px',
                          background: 'var(--border)',
                          borderRadius: '12px',
                          fontSize: '0.85rem',
                        }}
                      >
                        {resolveOptionLabel(locale, 'log.symptoms', sym)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {moods.length > 0 && (
                <div>
                  <span style={{ fontWeight: 600 }}>😶‍🌫️ {t('log.moodTitle')}: </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                    {moods.map((mood) => (
                      <span
                        key={mood}
                        style={{
                          padding: '4px 10px',
                          background: 'var(--border)',
                          borderRadius: '12px',
                          fontSize: '0.85rem',
                        }}
                      >
                        {resolveOptionLabel(locale, 'log.moods', mood)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {notes && (
                <div>
                  <span style={{ fontWeight: 600 }}>📝 {t('log.notesTitle')}: </span>
                  <p
                    style={{
                      background: 'var(--surface)',
                      padding: '12px',
                      borderRadius: '8px',
                      marginTop: '8px',
                      fontStyle: 'italic',
                    }}
                  >
                    {notes}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="card">
            <h2>🩸 {t('log.bleedingTitle')}</h2>
            <div style={{ display: 'flex', gap: '10px' }}>
              {BLEEDING_LEVELS.map((level) => (
                <button
                  type="button"
                  key={level}
                  onClick={() => setBleeding(bleeding === level ? null : level)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    borderRadius: '8px',
                    border: `2px solid ${bleeding === level ? 'var(--primary)' : 'var(--border)'}`,
                    background: bleeding === level ? 'var(--primary-light)' : 'transparent',
                    fontWeight: 600,
                  }}
                >
                  {t(`log.bleeding.${level}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>💧 {t('log.dischargeTitle')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {DISCHARGE_LEVELS.map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setDischarge(discharge === opt ? null : opt)}
                  style={chipStyle(discharge === opt, 'var(--secondary)')}
                >
                  {opt === 'eggwhite' ? '🥚 ' : ''}
                  {t(`log.discharge.${opt}`)}
                </button>
              ))}
            </div>
            {discharge === 'eggwhite' && (
              <p
                style={{
                  marginTop: '8px',
                  fontSize: '0.8rem',
                  color: 'var(--secondary)',
                  padding: '8px',
                  background: 'rgba(248,165,194,0.1)',
                  borderRadius: '6px',
                }}
              >
                🥚 {t('log.eggwhiteHint')}
              </p>
            )}
          </div>

          <div className="card">
            <h2>🤕 {t('log.symptomsTitle')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {SYMPTOM_KEYS.map((sym) => (
                <button
                  type="button"
                  key={sym}
                  onClick={() => toggleItem(symptoms, setSymptoms, sym)}
                  style={chipStyle(symptoms.includes(sym))}
                >
                  {t(`log.symptoms.${sym}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>😊 {t('log.moodTitle')}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {MOOD_KEYS.map((mood) => (
                <button
                  type="button"
                  key={mood}
                  onClick={() => toggleItem(moods, setMoods, mood)}
                  style={chipStyle(moods.includes(mood), 'var(--secondary)')}
                >
                  {t(`log.moods.${mood}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>📝 {t('log.notesTitle')}</h2>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('log.notesPlaceholder')}
              rows={3}
              style={{
                width: '100%',
                padding: '10px',
                borderRadius: '8px',
                resize: 'vertical',
              }}
            />
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={handleSave}
            disabled={saving}
            style={{ width: '100%', padding: '16px', fontSize: '1rem' }}
          >
            {saving ? t('log.savingButton') : `💾 ${t('log.saveButton')}`}
          </button>
        </>
      )}
    </div>
  );
}
