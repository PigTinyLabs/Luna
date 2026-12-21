import {
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCalendarRange } from '../../../shared/api/cycle';
import { useAuth } from '../../../shared/contexts/useAuth';
import { useI18n } from '../../../shared/contexts/useI18n';
import {
  formatIsoDateDisplay,
  getDateFnsLocale,
  toLocalIsoDate,
} from '../../../shared/i18n';
import type { CycleRecord, DayEvaluation } from '../../../shared/types/domain';

interface CycleHistoryModalProps {
  existingCycles: CycleRecord[];
  onSavePeriodDays: (selectedDates: string[]) => Promise<void>;
  onSaveStartDates: (startDates: string[]) => Promise<void>;
  onClose: () => void;
}

function previewPeriodClusters(selectedDates: string[]): Array<{ start: string; end: string; count: number }> {
  if (selectedDates.length === 0) return [];
  const sorted = [...new Set(selectedDates)].sort();
  const clusters: Array<{ start: string; end: string; count: number }> = [];
  let start = sorted[0];
  let end = sorted[0];
  let count = 1;

  for (let i = 1; i < sorted.length; i++) {
    const gap = differenceInCalendarDays(parseISO(sorted[i]), parseISO(end));
    if (gap <= 2) {
      end = sorted[i];
      count += 1;
    } else {
      clusters.push({ start, end, count });
      start = sorted[i];
      end = sorted[i];
      count = 1;
    }
  }
  clusters.push({ start, end, count });
  return clusters;
}

export function CycleHistoryModal({
  existingCycles,
  onSavePeriodDays,
  onSaveStartDates,
  onClose,
}: CycleHistoryModalProps) {
  const { currentUser } = useAuth();
  const { t, tList, locale } = useI18n();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [mode, setMode] = useState<'period' | 'start'>('period');
  const [calendarMap, setCalendarMap] = useState<Map<string, DayEvaluation>>(new Map());
  const [saving, setSaving] = useState(false);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: startDate, end: endDate });

  const rangeStartIso = toLocalIsoDate(startDate);
  const rangeEndIso = toLocalIsoDate(endDate);
  const todayIso = toLocalIsoDate(new Date());

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const list = await getCalendarRange({
          rangeStart: rangeStartIso,
          rangeEnd: rangeEndIso,
          today: todayIso,
        });
        if (!active) return;
        const map = new Map<string, DayEvaluation>();
        for (const item of list) {
          map.set(item.date, item);
        }
        setCalendarMap(map);
      } catch {
        return;
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [rangeStartIso, rangeEndIso, todayIso]);

  const cycleStartSet = useMemo(
    () => new Set(existingCycles.map((c) => c.startDate)),
    [existingCycles]
  );

  const toggleDay = (iso: string) => {
    if (selectedDates.includes(iso)) {
      setSelectedDates(selectedDates.filter((d) => d !== iso));
    } else {
      setSelectedDates([...selectedDates, iso]);
    }
  };

  const handleSave = async () => {
    if (selectedDates.length === 0) return;
    setSaving(true);
    try {
      const sorted = [...new Set(selectedDates)].sort();
      if (mode === 'period') {
        await onSavePeriodDays(sorted);
      } else {
        await onSaveStartDates(sorted);
      }
    } finally {
      setSaving(false);
    }
  };

  const clusters = useMemo(() => previewPeriodClusters(selectedDates), [selectedDates]);
  const sortedStarts = useMemo(() => [...new Set(selectedDates)].sort(), [selectedDates]);
  const weekdays = tList('weekdays.shortSun');
  const defaultPeriodDays = currentUser?.averagePeriodLength ?? 5;

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0,0,0,0.7)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          background: 'var(--surface)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderRadius: '24px 24px 0 0',
          padding: '24px 24px 40px 24px',
          maxHeight: '92vh',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px',
          }}
        >
          <h2 style={{ margin: 0 }}>{t('home.historyModalTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'var(--border)',
              borderRadius: '50%',
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
          <label
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              borderRadius: '10px',
              cursor: 'pointer',
              border: `2px solid ${mode === 'period' ? 'var(--primary)' : 'var(--border)'}`,
              background: mode === 'period' ? 'var(--primary-light)' : 'var(--surface)',
            }}
          >
            <input
              type="radio"
              name="mode"
              value="period"
              checked={mode === 'period'}
              onChange={() => setMode('period')}
            />
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
              {t('home.historyModePeriod')}
            </span>
          </label>
          <label
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              borderRadius: '10px',
              cursor: 'pointer',
              border: `2px solid ${mode === 'start' ? 'var(--primary)' : 'var(--border)'}`,
              background: mode === 'start' ? 'var(--primary-light)' : 'var(--surface)',
            }}
          >
            <input
              type="radio"
              name="mode"
              value="start"
              checked={mode === 'start'}
              onChange={() => setMode('start')}
            />
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
              {t('home.historyModeStart')}
            </span>
          </label>
        </div>

        <p style={{ fontSize: '0.85rem', marginBottom: '16px', textAlign: 'center' }}>
          {mode === 'period' ? t('home.historyModePeriodHint') : t('home.historyModeStartHint')}
        </p>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
          }}
        >
          <button
            type="button"
            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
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
          >
            <ChevronLeft size={20} />
          </button>
          <h3 style={{ margin: 0 }}>
            {format(currentMonth, 'MMMM yyyy', { locale: getDateFnsLocale(locale) })}
          </h3>
          <button
            type="button"
            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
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
          >
            <ChevronRight size={20} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '4px',
            marginBottom: '8px',
            textAlign: 'center',
          }}
        >
          {weekdays.map((d) => (
            <div key={d} style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>
              {d}
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '4px',
            marginBottom: '16px',
          }}
        >
          {days.map((day) => {
            const iso = toLocalIsoDate(day);
            const inMonth = isSameMonth(day, monthStart);
            const selected = selectedDates.includes(iso);
            const isToday = isSameDay(day, new Date());
            const status = calendarMap.get(iso)?.status;
            const isStart = cycleStartSet.has(iso);

            let background = 'transparent';
            let color = inMonth ? 'var(--text-main)' : 'var(--text-muted)';
            let border = 'none';
            let fontWeight = 'normal';

            if (selected) {
              background = 'var(--primary)';
              color = '#fff';
              fontWeight = 'bold';
            } else if (isStart) {
              background = '#e84393';
              color = '#fff';
              fontWeight = 'bold';
            } else if (status === 'menstruating') {
              background = 'rgba(232,67,147,0.25)';
              color = '#e84393';
              fontWeight = '600';
            } else if (status === 'predictedPeriod') {
              background = 'rgba(155,89,182,0.15)';
              color = 'var(--primary)';
              border = '1px dashed var(--primary)';
            } else if (status === 'ovulation') {
              background = 'var(--secondary)';
              color = '#333';
              fontWeight = 'bold';
            }

            if (isToday && !selected) {
              border = '2px solid var(--primary)';
            }

            return (
              <button
                type="button"
                key={iso}
                onClick={() => inMonth && toggleDay(iso)}
                style={{
                  aspectRatio: '1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  cursor: inMonth ? 'pointer' : 'default',
                  background,
                  color,
                  border,
                  fontWeight,
                  opacity: inMonth ? 1 : 0.3,
                  fontSize: '0.9rem',
                }}
              >
                {format(day, 'd')}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
          {[
            { color: '#e84393', label: t('home.historyLegendStart') },
            { color: 'rgba(232,67,147,0.25)', label: t('home.historyLegendPeriod') },
            {
              color: 'rgba(155,89,182,0.15)',
              label: t('home.historyLegendPredPeriod'),
              border: '1px dashed var(--primary)',
            },
            { color: 'var(--secondary)', label: t('home.historyLegendPredOvulation') },
            { color: 'var(--primary)', label: t('home.historyLegendSelected') },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.7rem',
                color: 'var(--text-muted)',
              }}
            >
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: item.color,
                  border: item.border || 'none',
                }}
              />
              {item.label}
            </div>
          ))}
        </div>

        {selectedDates.length > 0 && (
          <div
            style={{
              background: 'var(--background)',
              borderRadius: '10px',
              padding: '12px',
              marginBottom: '16px',
              fontSize: '0.85rem',
            }}
          >
            {mode === 'period' ? (
              <>
                <strong>{t('home.historySelectedPeriods', { count: clusters.length })}</strong>
                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {clusters.map((c) => (
                    <div
                      key={c.start}
                      style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}
                    >
                      <span>
                        {formatIsoDateDisplay(c.start, locale)} → {formatIsoDateDisplay(c.end, locale)}
                      </span>
                      <span>{t('home.historyDaysCount', { count: c.count })}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <strong>{t('home.historySelectedStarts', { count: sortedStarts.length })}</strong>
                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {sortedStarts.map((d) => (
                    <div
                      key={d}
                      style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}
                    >
                      <span>{formatIsoDateDisplay(d, locale)}</span>
                      <span>{t('home.historyDaysCount', { count: defaultPeriodDays })}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: '12px' }}>
          <button type="button" onClick={onClose} className="btn-secondary" style={{ flex: 1 }}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="btn-primary"
            style={{ flex: 1 }}
            disabled={selectedDates.length === 0 || saving}
          >
            {saving ? t('common.processing') : t('home.historySaveBtn')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
