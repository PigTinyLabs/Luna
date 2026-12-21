import {
  addMonths,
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
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../shared/contexts/useI18n';
import { toLocalIsoDate } from '../../../shared/i18n';
import type { DailyLogRecord } from '../../../shared/types/domain';

interface LogCalendarProps {
  value: string;
  onChange: (date: string) => void;
  logs: DailyLogRecord[];
}

export function LogCalendar({ value, onChange, logs }: LogCalendarProps) {
  const { tList } = useI18n();
  const [currentMonth, setCurrentMonth] = useState(() => parseISO(value));

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: startDate, end: endDate });
  const selectedDate = parseISO(value);
  const weekdays = tList('weekdays.shortSun');

  const hasLog = (dayIso: string) => {
    return logs.some(
      (log) =>
        log.logDate === dayIso &&
        (log.bleeding ||
          log.discharge ||
          log.symptoms.length > 0 ||
          log.moods.length > 0 ||
          Boolean(log.notes))
    );
  };

  return (
    <div
      style={{
        background: 'var(--surface)',
        borderRadius: '16px',
        padding: '16px',
        border: '1px solid var(--border)',
      }}
    >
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
          style={{
            padding: '8px',
            borderRadius: '50%',
            background: 'var(--background)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <ChevronLeft size={18} />
        </button>
        <h3 style={{ margin: 0, fontSize: '1rem' }}>{format(currentMonth, 'MM/yyyy')}</h3>
        <button
          type="button"
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          style={{
            padding: '8px',
            borderRadius: '50%',
            background: 'var(--background)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <ChevronRight size={18} />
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

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
        {days.map((day) => {
          const dayIso = toLocalIsoDate(day);
          const isSelected = isSameDay(day, selectedDate);
          const isToday = isSameDay(day, new Date());
          const inMonth = isSameMonth(day, monthStart);
          const logged = hasLog(dayIso);

          return (
            <button
              type="button"
              key={dayIso}
              onClick={() => onChange(dayIso)}
              style={{
                position: 'relative',
                padding: '10px 0',
                borderRadius: '50%',
                background: isSelected ? 'var(--primary)' : 'transparent',
                color: isSelected ? '#fff' : inMonth ? 'var(--text-main)' : 'var(--text-muted)',
                border: isToday && !isSelected ? '2px solid var(--primary)' : '2px solid transparent',
                opacity: inMonth ? 1 : 0.3,
                fontWeight: isSelected ? 'bold' : 'normal',
                fontSize: '0.9rem',
                boxShadow: isSelected ? '0 2px 8px rgba(155,89,182,0.4)' : 'none',
              }}
            >
              {format(day, 'd')}
              {logged && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '4px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: '4px',
                    height: '4px',
                    borderRadius: '50%',
                    background: isSelected ? 'white' : 'var(--primary)',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
