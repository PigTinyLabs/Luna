import { useI18n } from '../../../shared/contexts/useI18n';
import { formatIsoDateDisplay, getStatusLabel } from '../../../shared/i18n';
import type { DayStatus } from '../../../shared/types/domain';

interface DailyGuidanceCardProps {
  hasCycles: boolean;
  selectedDate: string;
  today: string;
  status: DayStatus;
}

function borderAccent(status: DayStatus): string {
  switch (status) {
    case 'ovulation':
      return 'var(--secondary)';
    case 'fertileHigh':
      return '#f8a5c2';
    case 'fertileLow':
      return '#3498db';
    case 'safe':
      return '#2ecc71';
    case 'pregnant':
      return '#38ada9';
    default:
      return '#e84393';
  }
}

export function DailyGuidanceCard({
  hasCycles,
  selectedDate,
  today,
  status,
}: DailyGuidanceCardProps) {
  const { t, locale } = useI18n();
  const isToday = selectedDate === today;
  const dateLabel = isToday
    ? t('home.today').toLowerCase()
    : formatIsoDateDisplay(selectedDate, locale, 'd/M');

  const statusText =
    status === 'ovulation' ? t('home.conceptionPeak') : getStatusLabel(locale, status);

  return (
    <div className="card">
      <h2>{t('home.todayStatusTitle', { label: dateLabel })}</h2>
      {hasCycles ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              padding: '16px',
              borderRadius: '8px',
              background: 'var(--surface)',
              borderLeft: `4px solid ${borderAccent(status)}`,
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1.1rem' }}>
              {t('home.conceptionChance', { chance: statusText })}
            </h3>
            <p style={{ margin: '8px 0 0 0', fontSize: '0.9rem', color: 'var(--text-main)' }}>
              {t(`guidance.statusDesc.${status}`)}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div
              style={{
                padding: '12px',
                borderRadius: '8px',
                background: 'rgba(251, 197, 49, 0.08)',
                border: '1px solid rgba(251, 197, 49, 0.2)',
              }}
            >
              <h4
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--secondary)',
                  marginBottom: '6px',
                }}
              >
                💡 {t('home.symptomsHintTitle')}
              </h4>
              <p style={{ fontSize: '0.8rem', margin: 0, lineHeight: 1.4 }}>
                {t(`guidance.symptoms.${status}`)}
              </p>
            </div>
            <div
              style={{
                padding: '12px',
                borderRadius: '8px',
                background: 'rgba(155, 89, 182, 0.06)',
                border: '1px solid rgba(155, 89, 182, 0.15)',
              }}
            >
              <h4
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--primary)',
                  marginBottom: '6px',
                }}
              >
                🌸 {t('home.adviceHintTitle')}
              </h4>
              <p style={{ fontSize: '0.8rem', margin: 0, lineHeight: 1.4 }}>
                {t(`guidance.tips.${status}`)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <p>{t('home.statusStartPrompt')}</p>
      )}
    </div>
  );
}
