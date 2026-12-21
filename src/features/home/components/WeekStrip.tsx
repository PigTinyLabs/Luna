import { format, isSameDay, parseISO } from 'date-fns';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../../shared/contexts/useI18n';
import { getDateFnsLocale } from '../../../shared/i18n';
import type { DayEvaluation, DayStatus } from '../../../shared/types/domain';
import { SLIDE_VARIANTS } from './slideVariants';

interface WeekStripProps {
  weekOffset: number;
  weekSlideDirection: number;
  selectedDate: string;
  today: string;
  stripDays: DayEvaluation[];
  onSelectDate: (isoDate: string) => void;
  onWeekSwipe: (direction: number) => void;
  onJumpToday: () => void;
}

function statusToMarkerClass(status: DayStatus): string {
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
      return 'low';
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

export function WeekStrip({
  weekOffset,
  weekSlideDirection,
  selectedDate,
  today,
  stripDays,
  onSelectDate,
  onWeekSwipe,
  onJumpToday,
}: WeekStripProps) {
  const { t, tList, locale } = useI18n();
  const weekdays = tList('weekdays.shortMon');
  const midDay = stripDays[3]?.date || selectedDate;
  const headerPattern = locale === 'vi' ? "d 'tháng' M, yyyy" : 'MMMM d, yyyy';
  const headerTitle = format(parseISO(midDay), headerPattern, {
    locale: getDateFnsLocale(locale),
  });

  const selectedParsed = parseISO(selectedDate);
  const todayParsed = parseISO(today);

  return (
    <>
      <div className="day-strip-header">
        <h2>{headerTitle}</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="calendar-icon-btn"
            onClick={() => onWeekSwipe(1)}
            title={t('home.prevWeek')}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="calendar-icon-btn"
            onClick={onJumpToday}
            title={t('home.today')}
            style={
              weekOffset === 0
                ? { background: 'var(--primary)', color: 'white', borderColor: 'var(--primary)' }
                : undefined
            }
          >
            <CalendarIcon size={16} />
          </button>
          <button
            type="button"
            className="calendar-icon-btn"
            onClick={() => onWeekSwipe(-1)}
            title={t('home.nextWeek')}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="day-strip-weekdays">
        {weekdays.map((label, idx) => (
          <span key={label} className={idx >= 5 ? 'weekend' : ''}>
            {label}
          </span>
        ))}
      </div>

      <div className="day-strip-swipe-container">
        <AnimatePresence initial={false} custom={weekSlideDirection} mode="popLayout">
          <motion.div
            key={weekOffset}
            custom={weekSlideDirection}
            variants={SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: 'tween', ease: 'easeInOut', duration: 0.3 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={1}
            onDragEnd={(_, { offset }) => {
              if (offset.x < -50) onWeekSwipe(-1);
              else if (offset.x > 50) onWeekSwipe(1);
            }}
            className="day-strip"
            style={{ position: 'absolute', width: '100%' }}
          >
            {stripDays.map((day) => {
              const parsed = parseISO(day.date);
              const isActive = isSameDay(parsed, selectedParsed);
              const isDayToday = isSameDay(parsed, todayParsed);
              const marker = statusToMarkerClass(day.status);

              return (
                <div
                  key={day.date}
                  className={`day-strip-item ${isActive ? 'active' : ''} ${isDayToday ? 'today' : ''}`}
                  onClick={() => onSelectDate(day.date)}
                >
                  <span className={`day-num ${marker}`}>{format(parsed, 'd')}</span>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  );
}
