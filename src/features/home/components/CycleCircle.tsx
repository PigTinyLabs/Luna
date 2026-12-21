import { AnimatePresence, motion } from 'framer-motion';
import { useI18n } from '../../../shared/contexts/useI18n';
import { getStatusLabel } from '../../../shared/i18n';
import type { DayEvaluation, DayStatus, NextEvents } from '../../../shared/types/domain';
import { SLIDE_VARIANTS } from './slideVariants';

interface CycleCircleProps {
  hasCycles: boolean;
  selectedDate: string;
  today: string;
  slideDirection: number;
  selectedDay: DayEvaluation;
  nextEvents: NextEvents;
  onDaySwipe: (direction: number) => void;
}

function badgeColor(status: DayStatus): string {
  switch (status) {
    case 'ovulation':
      return 'var(--secondary)';
    case 'fertileHigh':
      return 'var(--primary)';
    case 'fertileLow':
      return '#3498db';
    case 'safe':
      return '#27ae60';
    default:
      return '#e84393';
  }
}

export function CycleCircle({
  hasCycles,
  selectedDate,
  today,
  slideDirection,
  selectedDay,
  nextEvents,
  onDaySwipe,
}: CycleCircleProps) {
  const { t, locale } = useI18n();

  const isSelectedToday = selectedDate === today;
  const isSelectedFutureOrToday = selectedDate >= today;
  const isLateTodayView = nextEvents.isLate && selectedDay.status === 'late';
  const showCountdownOverride =
    !selectedDay.isPredicted &&
    !nextEvents.isLate &&
    isSelectedFutureOrToday &&
    ((nextEvents.daysUntilNextPeriod !== null &&
      nextEvents.daysUntilNextPeriod > 0 &&
      nextEvents.daysUntilNextPeriod <= 3) ||
      (nextEvents.daysUntilNextOvulation !== null &&
        nextEvents.daysUntilNextOvulation > 0 &&
        nextEvents.daysUntilNextOvulation <= 3));

  const isTransparentCircle = selectedDay.isPredicted || showCountdownOverride;
  const statusLabel = getStatusLabel(locale, selectedDay.status);

  const renderBadge = () => {
    const color = badgeColor(selectedDay.status);
    const label =
      selectedDay.status === 'menstruating' || selectedDay.status === 'predictedPeriod'
        ? statusLabel
        : t('home.conceptionChance', {
            chance:
              selectedDay.status === 'ovulation'
                ? t('home.conceptionPeak')
                : statusLabel,
          });

    return (
      <div
        style={{
          marginTop: '12px',
          padding: '6px 14px',
          borderRadius: '20px',
          fontSize: '0.8rem',
          fontWeight: 'bold',
          whiteSpace: 'nowrap',
          border: `2px solid ${color}`,
          color: selectedDay.status === 'ovulation' ? 'var(--text-main)' : color,
        }}
      >
        {label}
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        justifyContent: 'center',
        height: '270px',
        marginBottom: '32px',
        touchAction: 'pan-y',
        cursor: 'grab',
      }}
    >
      <AnimatePresence initial={false} custom={slideDirection} mode="popLayout">
        <motion.div
          key={selectedDate}
          custom={slideDirection}
          variants={SLIDE_VARIANTS}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: 'tween', ease: 'easeInOut', duration: 0.3 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={1}
          onDragEnd={(_, { offset }) => {
            if (offset.x < -50) onDaySwipe(-1);
            else if (offset.x > 50) onDaySwipe(1);
          }}
          style={{
            position: 'absolute',
            width: '250px',
            height: '250px',
            borderRadius: '50%',
            background: isLateTodayView
              ? 'radial-gradient(circle at 40% 35%, rgba(232,67,147,0.18) 0%, rgba(232,67,147,0.06) 60%, transparent 100%)'
              : isTransparentCircle
                ? 'transparent'
                : hasCycles
                  ? 'var(--surface)'
                  : 'var(--border)',
            border: isLateTodayView
              ? '3px dashed rgba(232,67,147,0.6)'
              : isTransparentCircle
                ? 'none'
                : `10px solid ${
                    selectedDay.status === 'ovulation'
                      ? 'var(--secondary)'
                      : selectedDay.status === 'menstruating' ||
                          selectedDay.status === 'predictedPeriod'
                        ? '#e84393'
                        : 'var(--primary-light)'
                  }`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: isLateTodayView
              ? undefined
              : isTransparentCircle
                ? 'none'
                : selectedDay.status === 'ovulation'
                  ? '0 0 30px rgba(253, 203, 110, 0.3)'
                  : 'var(--shadow-md)',
            animation: isLateTodayView ? 'lateGlow 2.5s ease-in-out infinite' : undefined,
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            transition: 'box-shadow 0.4s ease, border-color 0.4s ease, background 0.4s ease',
          }}
        >
          {selectedDay.status === 'pregnant' && selectedDay.pregnancy ? (
            <>
              <span style={{ fontSize: '2.5rem', marginBottom: '8px' }}>🤰</span>
              <span
                style={{
                  color: 'rgba(232,67,147,0.7)',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                }}
              >
                {t('home.pregnancyLabel')}
              </span>
              <h2
                style={{
                  fontSize: '2.2rem',
                  margin: '4px 0',
                  color: 'var(--text-main)',
                  lineHeight: 1.1,
                  fontWeight: 800,
                  textAlign: 'center',
                }}
              >
                {t('home.pregnancyWeek', { weeks: selectedDay.pregnancy.weeks })}
              </h2>
              {selectedDay.pregnancy.extraDays > 0 && (
                <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.95rem' }}>
                  {t('home.pregnancyExtraDays', { days: selectedDay.pregnancy.extraDays })}
                </span>
              )}
            </>
          ) : isLateTodayView ? (
            <>
              <span style={{ fontSize: '1.5rem', marginBottom: '4px' }}>⚠️</span>
              <span
                style={{
                  color: 'rgba(232,67,147,0.7)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                {t('home.lateTitle')}
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', margin: '4px 0 2px' }}>
                <h2 style={{ fontSize: '4.5rem', margin: 0, color: '#e84393', lineHeight: 1, fontWeight: 900 }}>
                  {nextEvents.lateDays}
                </h2>
                <span style={{ color: 'rgba(232,67,147,0.8)', fontWeight: 600, fontSize: '1.1rem' }}>
                  {t('home.countdownDayLabel')}
                </span>
              </div>
            </>
          ) : isSelectedToday && nextEvents.daysUntilNextPeriod === 0 ? (
            <>
              <h2
                style={{
                  fontSize: '2.3rem',
                  margin: '4px 0',
                  color: 'var(--primary)',
                  lineHeight: 1.2,
                  fontWeight: 800,
                  textAlign: 'center',
                }}
              >
                {t('home.periodStartsToday')}
              </h2>
              <span
                style={{
                  color: 'var(--primary)',
                  fontWeight: 600,
                  fontSize: '1rem',
                  textAlign: 'center',
                  padding: '0 16px',
                }}
              >
                {t('home.periodStartsTodaySub')}
              </span>
            </>
          ) : showCountdownOverride ? (
            <>
              <span
                style={{
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  fontSize: '1rem',
                  marginBottom: '8px',
                }}
              >
                {nextEvents.daysUntilNextPeriod !== null && nextEvents.daysUntilNextPeriod <= 3
                  ? t('home.periodIn')
                  : t('home.ovulationIn')}
              </span>
              <h2
                style={{
                  fontSize: '2.8rem',
                  margin: '4px 0',
                  color: 'var(--text-main)',
                  lineHeight: 1.1,
                  fontWeight: 800,
                  textAlign: 'center',
                }}
              >
                {t('home.countdownDays', {
                  days:
                    nextEvents.daysUntilNextPeriod !== null && nextEvents.daysUntilNextPeriod <= 3
                      ? nextEvents.daysUntilNextPeriod
                      : (nextEvents.daysUntilNextOvulation ?? 0),
                })}
              </h2>
            </>
          ) : selectedDay.isPredicted ? (
            <>
              <span
                style={{
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  fontSize: '1rem',
                  marginBottom: '8px',
                }}
              >
                {t('home.predictedPrefix')}
              </span>
              <h2
                style={{
                  fontSize: '2rem',
                  margin: 0,
                  color: 'var(--text-main)',
                  lineHeight: 1.2,
                  fontWeight: 800,
                  textAlign: 'center',
                  padding: '0 16px',
                }}
              >
                {selectedDay.status === 'predictedPeriod'
                  ? t('home.predictedPeriodDay', { day: selectedDay.cycleDay })
                  : selectedDay.status === 'ovulation'
                    ? t('home.predictedOvulationDay')
                    : t('home.predictedCycleDay', { day: selectedDay.cycleDay })}
              </h2>
              {renderBadge()}
            </>
          ) : hasCycles ? (
            <>
              {selectedDay.status === 'menstruating' ? (
                <>
                  <h2 style={{ fontSize: '3.5rem', margin: 0, color: 'var(--primary)', lineHeight: 1 }}>
                    {selectedDay.cycleDay > 0 ? selectedDay.cycleDay : 1}
                  </h2>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginTop: '8px' }}>
                    {t('home.cycleDayLabel')}
                  </span>
                </>
              ) : selectedDay.status === 'ovulation' ? (
                <>
                  <span
                    style={{
                      color: 'var(--text-main)',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      marginBottom: '8px',
                    }}
                  >
                    🥚 {t('home.ovulationToday')}
                  </span>
                  <span
                    style={{
                      color: 'var(--ovulation-text)',
                      fontWeight: 800,
                      fontSize: '2.1rem',
                      marginBottom: '4px',
                    }}
                  >
                    {t('home.ovulationLabel')}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    {t('home.ovulationPeak')}
                  </span>
                </>
              ) : nextEvents.daysUntilNextOvulation !== null &&
                nextEvents.daysUntilNextPeriod !== null &&
                nextEvents.daysUntilNextOvulation < nextEvents.daysUntilNextPeriod &&
                nextEvents.daysUntilNextOvulation >= 0 ? (
                <>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.85rem' }}>
                    {t('home.ovulationIn')}
                  </span>
                  <h2
                    style={{
                      fontSize: '3.5rem',
                      margin: '4px 0',
                      color: 'var(--secondary)',
                      lineHeight: 1,
                      fontWeight: 800,
                    }}
                  >
                    {nextEvents.daysUntilNextOvulation}
                  </h2>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.9rem' }}>
                    {t('home.countdownDayLabel')}
                  </span>
                </>
              ) : nextEvents.daysUntilNextPeriod !== null && nextEvents.daysUntilNextPeriod >= 0 ? (
                <>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.85rem' }}>
                    {t('home.periodIn')}
                  </span>
                  <h2
                    style={{
                      fontSize: '3.5rem',
                      margin: '4px 0',
                      color: 'var(--primary)',
                      lineHeight: 1,
                      fontWeight: 800,
                    }}
                  >
                    {nextEvents.daysUntilNextPeriod}
                  </h2>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.9rem' }}>
                    {t('home.countdownDayLabel')}
                  </span>
                </>
              ) : (
                <>
                  <h2 style={{ fontSize: '3.5rem', margin: 0, color: 'var(--primary)', lineHeight: 1 }}>
                    {selectedDay.cycleDay > 0 ? selectedDay.cycleDay : 1}
                  </h2>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginTop: '8px' }}>
                    {t('home.cycleDayLabel')}
                  </span>
                </>
              )}
              {renderBadge()}
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '20px' }}>
              <h3 style={{ color: 'var(--text-muted)' }}>{t('home.noData')}</h3>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
