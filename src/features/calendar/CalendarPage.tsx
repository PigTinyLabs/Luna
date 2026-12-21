import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCalendarRange } from '../../shared/api/cycle';
import { ErrorBanner } from '../../shared/components/ErrorBanner';
import { PartnerToggle } from '../../shared/components/PartnerToggle';
import { useAuth } from '../../shared/contexts/useAuth';
import { useI18n } from '../../shared/contexts/useI18n';
import type { AppErrorShape } from '../../shared/errors/errorCode';
import { normalizeError } from '../../shared/errors/errorCode';
import { getDateFnsLocale, toLocalIsoDate } from '../../shared/i18n';
import type { DayEvaluation, DayStatus } from '../../shared/types/domain';

function statusToCellClass(status?: DayStatus): string {
  switch (status) {
    case 'menstruating':
      return 'period';
    case 'predictedPeriod':
      return 'predicted-period';
    case 'ovulation':
      return 'ovulation';
    case 'fertileHigh':
      return 'fertile';
    case 'fertileLow':
      return 'low-chance';
    case 'safe':
      return 'safe';
    case 'late':
      return 'late';
    case 'pregnant':
      return 'pregnancy';
    default:
      return '';
  }
}

export function CalendarPage() {
  const { currentUser, viewingUserId, usePartnerData } = useAuth();
  const { t, tList, locale } = useI18n();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [evaluations, setEvaluations] = useState<Map<string, DayEvaluation>>(new Map());
  const [error, setError] = useState<AppErrorShape | null>(null);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const rangeStartIso = toLocalIsoDate(gridStart);
  const rangeEndIso = toLocalIsoDate(gridEnd);
  const todayIso = toLocalIsoDate(new Date());

  useEffect(() => {
    let active = true;
    const loadRange = async () => {
      if (!viewingUserId) return;
      try {
        const list = await getCalendarRange({
          targetUserId: viewingUserId,
          rangeStart: rangeStartIso,
          rangeEnd: rangeEndIso,
          today: todayIso,
        });
        if (!active) return;
        const map = new Map<string, DayEvaluation>();
        for (const item of list) {
          map.set(item.date, item);
        }
        setEvaluations(map);
        setError(null);
      } catch (err) {
        if (active) setError(normalizeError(err));
      }
    };
    void loadRange();
    return () => {
      active = false;
    };
  }, [viewingUserId, rangeStartIso, rangeEndIso, todayIso]);

  const weekdays = tList('weekdays.shortSun');
  const partnerName = currentUser?.partnerName || t('partner.defaultName');

  return (
    <div className="animate-fade-in">
      <PartnerToggle />
      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <h1>
        {t('calendar.title')} {usePartnerData ? `(${partnerName})` : ''}
      </h1>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px',
          }}
        >
          <button
            type="button"
            className="btn-secondary"
            style={{
              padding: '8px',
              borderRadius: '50%',
              background: 'transparent',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={() => setCurrentDate(subMonths(currentDate, 1))}
          >
            <ChevronLeft size={20} />
          </button>
          <h2 style={{ margin: 0 }}>
            {format(currentDate, 'MMMM yyyy', { locale: getDateFnsLocale(locale) })}
          </h2>
          <button
            type="button"
            className="btn-secondary"
            style={{
              padding: '8px',
              borderRadius: '50%',
              background: 'transparent',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={() => setCurrentDate(addMonths(currentDate, 1))}
          >
            <ChevronRight size={20} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '8px',
            textAlign: 'center',
          }}
        >
          {weekdays.map((dayLabel) => (
            <div
              key={dayLabel}
              style={{ fontWeight: 'bold', color: 'var(--text-muted)', fontSize: '0.8rem' }}
            >
              {dayLabel}
            </div>
          ))}

          {days.map((day) => {
            const iso = toLocalIsoDate(day);
            const evaluation = evaluations.get(iso);
            const cellClass = statusToCellClass(evaluation?.status);
            const showIcon =
              evaluation?.status === 'menstruating' ||
              evaluation?.status === 'predictedPeriod';

            return (
              <div
                key={iso}
                className={`calendar-cell ${!isSameMonth(day, monthStart) ? 'disabled' : ''} ${isSameDay(day, new Date()) ? 'today' : ''} ${cellClass}`}
              >
                {format(day, 'd')}
                {showIcon && (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: '2px',
                      right: '2px',
                      fontSize: '0.68rem',
                    }}
                  >
                    {currentUser?.periodIcon || '🩸'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: '20px',
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--primary)' }} />
            {t('calendar.legendPeriod')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'rgba(155, 89, 182, 0.2)',
                border: '1px dashed var(--primary)',
              }}
            />
            {t('calendar.legendPredictedPeriod')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'var(--secondary)',
                boxShadow: '0 0 5px var(--secondary)',
              }}
            />
            {t('calendar.legendOvulation')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'rgba(248, 165, 194, 0.5)',
                border: '1px dashed var(--secondary)',
              }}
            />
            {t('calendar.legendFertileHigh')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'rgba(52, 152, 219, 0.4)',
              }}
            />
            {t('calendar.legendFertileLow')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'rgba(46, 204, 113, 0.4)',
              }}
            />
            {t('calendar.legendSafe')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'rgba(232, 67, 147, 0.25)',
                border: '1px dashed #e84393',
              }}
            />
            {t('calendar.legendLate')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #a8e6cf, #dcedc1)',
              }}
            />
            {t('calendar.legendPregnancy')}
          </div>
        </div>
      </div>
    </div>
  );
}
