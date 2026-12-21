import { addDays, parseISO, startOfWeek, subDays } from 'date-fns';
import { useCallback, useEffect, useState } from 'react';
import {
  addHistoricalCyclesByPeriodDays,
  addHistoricalCyclesByStarts,
  getAllCycles,
  getHomeOverview,
  startNewCycle,
} from '../../shared/api/cycle';
import { updateProfile } from '../../shared/api/profile';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { ErrorBanner } from '../../shared/components/ErrorBanner';
import { PartnerToggle } from '../../shared/components/PartnerToggle';
import { useAuth } from '../../shared/contexts/useAuth';
import { useI18n } from '../../shared/contexts/useI18n';
import type { AppErrorShape } from '../../shared/errors/errorCode';
import { normalizeError } from '../../shared/errors/errorCode';
import { formatIsoDateDisplay, toLocalIsoDate } from '../../shared/i18n';
import type { CycleRecord, HomeOverview } from '../../shared/types/domain';
import { CycleCircle } from './components/CycleCircle';
import { CycleHistoryModal } from './components/CycleHistoryModal';
import { CycleStatsCard } from './components/CycleStatsCard';
import { CycleTrendChart } from './components/CycleTrendChart';
import { DailyCheckinModal } from './components/DailyCheckinModal';
import { DailyGuidanceCard } from './components/DailyGuidanceCard';
import { WeekStrip } from './components/WeekStrip';

export function HomePage() {
  const { currentUser, viewingUserId, usePartnerData, setProfileDirect } = useAuth();
  const { t, locale } = useI18n();

  const [today, setToday] = useState(() => toLocalIsoDate(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => toLocalIsoDate(new Date()));
  const [weekOffset, setWeekOffset] = useState(0);
  const [slideDirection, setSlideDirection] = useState(0);
  const [weekSlideDirection, setWeekSlideDirection] = useState(0);

  const [overview, setOverview] = useState<HomeOverview | null>(null);
  const [cycles, setCycles] = useState<CycleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showDailyCheckin, setShowDailyCheckin] = useState(false);
  const [pregnancyDialog, setPregnancyDialog] = useState<'start' | 'cancel' | null>(null);
  const [error, setError] = useState<AppErrorShape | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isMale = currentUser?.gender === 'male';
  const isReadOnly = isMale || usePartnerData;
  const partnerName = currentUser?.partnerName || t('partner.defaultName');

  const computeWeekStartIso = useCallback(
    (offset: number) => {
      const base = addDays(parseISO(today), offset * 7);
      return toLocalIsoDate(startOfWeek(base, { weekStartsOn: 1 }));
    },
    [today]
  );

  const loadData = useCallback(async () => {
    if (!viewingUserId) return;
    const currentToday = toLocalIsoDate(new Date());
    setToday(currentToday);
    const weekStartIso = toLocalIsoDate(
      startOfWeek(addDays(parseISO(currentToday), weekOffset * 7), { weekStartsOn: 1 })
    );
    try {
      const ov = await getHomeOverview({
        targetUserId: viewingUserId,
        selectedDate,
        weekStart: weekStartIso,
        today: currentToday,
      });
      setOverview(ov);
      setError(null);
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  }, [viewingUserId, selectedDate, weekOffset]);

  const openHistoryModal = async () => {
    if (!viewingUserId) return;
    try {
      const allCycles = await getAllCycles(viewingUserId);
      setCycles(allCycles);
      setShowHistoryModal(true);
    } catch (err) {
      setError(normalizeError(err));
    }
  };

  useEffect(() => {
    let active = true;
    const fetchOnMountOrChange = async () => {
      if (!viewingUserId) return;
      const currentToday = toLocalIsoDate(new Date());
      const weekStartIso = toLocalIsoDate(
        startOfWeek(addDays(parseISO(currentToday), weekOffset * 7), { weekStartsOn: 1 })
      );
      try {
        const ov = await getHomeOverview({
          targetUserId: viewingUserId,
          selectedDate,
          weekStart: weekStartIso,
          today: currentToday,
        });
        if (!active) return;
        setToday(currentToday);
        setOverview(ov);
        setError(null);
      } catch (err) {
        if (active) setError(normalizeError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchOnMountOrChange();
    return () => {
      active = false;
    };
  }, [viewingUserId, selectedDate, weekOffset]);

  useEffect(() => {
    if (!currentUser || isReadOnly) return;
    const todayStr = toLocalIsoDate(new Date());
    const lastCheckinDate = localStorage.getItem(`lastCheckinDate_${currentUser.id}`);
    if (lastCheckinDate !== todayStr) {
      const timer = setTimeout(() => setShowDailyCheckin(true), 800);
      return () => clearTimeout(timer);
    }
  }, [currentUser, isReadOnly]);

  const handleCloseDailyCheckin = () => {
    if (currentUser) {
      localStorage.setItem(`lastCheckinDate_${currentUser.id}`, toLocalIsoDate(new Date()));
    }
    setShowDailyCheckin(false);
  };

  const handleDaySwipe = (direction: number) => {
    setSlideDirection(direction);
    const prev = parseISO(selectedDate);
    const next = direction > 0 ? subDays(prev, 1) : addDays(prev, 1);
    const prevWeek = toLocalIsoDate(startOfWeek(prev, { weekStartsOn: 1 }));
    const nextWeek = toLocalIsoDate(startOfWeek(next, { weekStartsOn: 1 }));
    if (prevWeek !== nextWeek) {
      setWeekOffset((w) => (direction > 0 ? w - 1 : w + 1));
    }
    setSelectedDate(toLocalIsoDate(next));
  };

  const handleWeekSwipe = (direction: number) => {
    setWeekSlideDirection(direction);
    setWeekOffset((w) => (direction > 0 ? w - 1 : w + 1));
    const prev = parseISO(selectedDate);
    const next = direction > 0 ? subDays(prev, 7) : addDays(prev, 7);
    setSelectedDate(toLocalIsoDate(next));
  };

  const handleJumpToday = () => {
    const nowIso = toLocalIsoDate(new Date());
    setToday(nowIso);
    setWeekOffset(0);
    setSelectedDate(nowIso);
  };

  const handleSelectDate = (isoDate: string) => {
    const targetWeek = toLocalIsoDate(startOfWeek(parseISO(isoDate), { weekStartsOn: 1 }));
    const currentWeekStart = computeWeekStartIso(weekOffset);
    if (targetWeek !== currentWeekStart) {
      const todayWeek = toLocalIsoDate(startOfWeek(parseISO(today), { weekStartsOn: 1 }));
      const diffMs = parseISO(targetWeek).getTime() - parseISO(todayWeek).getTime();
      setWeekOffset(Math.round(diffMs / (7 * 24 * 60 * 60 * 1000)));
    }
    setSelectedDate(isoDate);
  };

  const handleStartPeriod = async (dateIso: string) => {
    setError(null);
    setSuccess(null);
    try {
      await startNewCycle(dateIso);
      await loadData();
    } catch (err) {
      setError(normalizeError(err));
    }
  };

  const handleSavePeriodDays = async (selectedDates: string[]) => {
    setError(null);
    setSuccess(null);
    try {
      await addHistoricalCyclesByPeriodDays(selectedDates);
      setShowHistoryModal(false);
      await loadData();
      setSuccess(t('home.historySaved'));
    } catch (err) {
      setError(normalizeError(err));
    }
  };

  const handleSaveStartDates = async (startDates: string[]) => {
    setError(null);
    setSuccess(null);
    try {
      await addHistoricalCyclesByStarts(startDates);
      setShowHistoryModal(false);
      await loadData();
      setSuccess(t('home.historySaved'));
    } catch (err) {
      setError(normalizeError(err));
    }
  };

  const handlePregnancyConfirm = async () => {
    if (!pregnancyDialog) return;
    try {
      const updated = await updateProfile({
        pregnancyStartDate: pregnancyDialog === 'start' ? selectedDate : null,
      });
      setProfileDirect(updated);
      setPregnancyDialog(null);
      await loadData();
    } catch (err) {
      setError(normalizeError(err));
      setPregnancyDialog(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="animate-fade-in">
        <p>{t('home.loadingData')}</p>
      </div>
    );
  }

  if (isMale && !currentUser?.partnerId) {
    return (
      <div className="animate-fade-in">
        <h1>{t('home.greeting')} 👋</h1>
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <h2>{t('partner.emptyMaleTitle')}</h2>
          <p style={{ marginTop: '12px' }}>{t('partner.emptyMaleDesc')}</p>
        </div>
      </div>
    );
  }

  const hasCycles = Boolean(overview?.prediction);
  const selectedDay = overview?.selectedDay ?? {
    date: selectedDate,
    status: 'unknown',
    cycleDay: 0,
    isPredicted: false,
    pregnancy: null,
  };
  const nextEvents = overview?.nextEvents ?? {
    nextPeriodDate: null,
    nextOvulationDate: null,
    daysUntilNextPeriod: null,
    daysUntilNextOvulation: null,
    isLate: false,
    lateDays: 0,
  };
  const prediction = overview?.prediction ?? null;

  return (
    <>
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

        {overview && (
          <WeekStrip
            weekOffset={weekOffset}
            weekSlideDirection={weekSlideDirection}
            selectedDate={selectedDate}
            today={today}
            stripDays={overview.stripDays}
            onSelectDate={handleSelectDate}
            onWeekSwipe={handleWeekSwipe}
            onJumpToday={handleJumpToday}
          />
        )}

        <h1>
          {isReadOnly
            ? `${t('home.greetingPartner', { name: partnerName })} 👋`
            : `${t('home.greeting')} 👋`}
        </h1>
        <p style={{ marginBottom: '24px' }}>
          {isMale
            ? t('home.subtitleMale', { name: partnerName })
            : usePartnerData
              ? t('home.subtitlePartner', { name: partnerName })
              : t('home.subtitleSelf')}
        </p>

        <CycleCircle
          hasCycles={hasCycles}
          selectedDate={selectedDate}
          today={today}
          slideDirection={slideDirection}
          selectedDay={selectedDay}
          nextEvents={nextEvents}
          onDaySwipe={handleDaySwipe}
        />

        {selectedDate <= today && !isReadOnly && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              alignItems: 'center',
              marginBottom: '16px',
            }}
          >
            {selectedDay.status === 'pregnant' ? (
              <button
                type="button"
                onClick={() => setPregnancyDialog('cancel')}
                style={{
                  background: 'var(--surface)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border)',
                  padding: '10px 20px',
                  borderRadius: '24px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                }}
              >
                {t('home.cancelPregnancy')}
              </button>
            ) : (
              <>
                {selectedDay.status !== 'menstruating' && selectedDay.status !== 'ovulation' && (
                  <button
                    type="button"
                    onClick={() => void handleStartPeriod(selectedDate)}
                    style={{
                      background: 'linear-gradient(135deg, #e84393, #c0307a)',
                      color: 'white',
                      padding: '12px 24px',
                      borderRadius: '24px',
                      fontWeight: 700,
                      fontSize: '1rem',
                      boxShadow: '0 4px 14px rgba(232, 67, 147, 0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      width: '80%',
                      justifyContent: 'center',
                    }}
                  >
                    <span style={{ fontSize: '1.2rem' }}>♥</span>
                    {selectedDate === today
                      ? t('home.logPeriodToday')
                      : t('home.logPeriodOnDate')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPregnancyDialog('start')}
                  style={{
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    border: '1px dashed var(--border)',
                    padding: '8px 16px',
                    borderRadius: '20px',
                    fontWeight: 500,
                    fontSize: '0.85rem',
                  }}
                >
                  🤰 {t('home.startPregnancy')}
                </button>
              </>
            )}
          </div>
        )}

        {hasCycles && nextEvents.nextOvulationDate && !nextEvents.isLate && (
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: '12px',
              padding: '12px 16px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-sm)',
              border: '1px solid var(--border)',
            }}
          >
            <span
              style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              🥚 {t('home.expectedOvulationBanner')}
            </span>
            <span style={{ fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--secondary)' }}>
              {formatIsoDateDisplay(nextEvents.nextOvulationDate, locale)}
            </span>
          </div>
        )}

        {hasCycles && nextEvents.daysUntilNextPeriod !== null && (
          <div
            style={{
              background:
                nextEvents.isLate || nextEvents.daysUntilNextPeriod <= 3
                  ? 'linear-gradient(135deg, var(--primary), #a29bfe)'
                  : 'var(--surface)',
              borderRadius: '12px',
              padding: '14px 20px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-sm)',
              border: '1px solid var(--border)',
            }}
          >
            <span
              style={{
                fontSize: '0.9rem',
                color:
                  nextEvents.isLate || nextEvents.daysUntilNextPeriod <= 3
                    ? '#fff'
                    : 'var(--text-muted)',
              }}
            >
              {nextEvents.isLate ? `⚠️ ${t('home.lateBanner')}` : t('home.nextPeriodBanner')}
            </span>
            <span
              style={{
                fontWeight: 'bold',
                fontSize: '1.1rem',
                color:
                  nextEvents.isLate || nextEvents.daysUntilNextPeriod <= 3
                    ? '#fff'
                    : 'var(--primary)',
              }}
            >
              {nextEvents.isLate
                ? `${nextEvents.lateDays} ${t('common.daysUnit')}`
                : nextEvents.daysUntilNextPeriod <= 0
                  ? t('home.dueNow')
                  : t('home.daysRemaining', { days: nextEvents.daysUntilNextPeriod })}
            </span>
          </div>
        )}

        {overview?.summaryMetrics && <CycleStatsCard metrics={overview.summaryMetrics} />}

        {overview && (
          <CycleTrendChart
            points={overview.trendPoints}
            totalCount={overview.totalValidCyclesForTrend}
            averageLength={
              prediction?.averageCycleLength ?? currentUser?.averageCycleLength ?? 28
            }
          />
        )}

        <div className="card">
          <h2>{t('home.quickActionsTitle')}</h2>
          {isReadOnly ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {usePartnerData && !isMale && (
                <p style={{ fontSize: '0.9rem' }}>
                  🔒 {t('partner.readOnlyNotice', { name: partnerName })}
                </p>
              )}
              {prediction ? (
                <>
                  <p>
                    <strong>{t('home.nextPeriodLabel')}</strong>{' '}
                    {formatIsoDateDisplay(prediction.nextPeriodStart, locale)}
                  </p>
                  <p>
                    <strong>{t('home.nextOvulationLabel')}</strong>{' '}
                    {formatIsoDateDisplay(prediction.ovulationDate, locale)}
                  </p>
                </>
              ) : (
                <p style={{ fontSize: '0.9rem', textAlign: 'center' }}>
                  {t('partner.noDataYet', { name: partnerName })}
                </p>
              )}
            </div>
          ) : !hasCycles ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p style={{ fontSize: '0.9rem', textAlign: 'center' }}>
                {t('home.emptyCyclePrompt')}
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleStartPeriod(today)}
              >
                {t('home.startTodayCta')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%', background: 'transparent', border: '1px solid var(--border)' }}
                onClick={() => void openHistoryModal()}
              >
                📅 {t('home.addHistoryCta')}
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {prediction && (
                <>
                  <p>
                    <strong>{t('home.nextPeriodLabel')}</strong>{' '}
                    {formatIsoDateDisplay(prediction.nextPeriodStart, locale)}
                  </p>
                  <p>
                    <strong>{t('home.nextOvulationLabel')}</strong>{' '}
                    {formatIsoDateDisplay(prediction.ovulationDate, locale)}
                  </p>
                </>
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%', marginTop: '6px' }}
                onClick={() => void handleStartPeriod(today)}
              >
                {t('home.startNewCycleCta')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%', background: 'transparent', border: '1px solid var(--border)' }}
                onClick={() => void openHistoryModal()}
              >
                📅 {t('home.addHistoryCta')}
              </button>
            </div>
          )}
        </div>

        <DailyGuidanceCard
          hasCycles={hasCycles}
          selectedDate={selectedDate}
          today={today}
          status={selectedDay.status}
        />
      </div>

      {showHistoryModal && (
        <CycleHistoryModal
          existingCycles={cycles}
          onClose={() => setShowHistoryModal(false)}
          onSavePeriodDays={handleSavePeriodDays}
          onSaveStartDates={handleSaveStartDates}
        />
      )}

      {showDailyCheckin && <DailyCheckinModal onClose={handleCloseDailyCheckin} />}

      <ConfirmDialog
        open={pregnancyDialog !== null}
        title={
          pregnancyDialog === 'cancel'
            ? t('home.cancelPregnancy')
            : t('home.startPregnancy')
        }
        description={
          pregnancyDialog === 'cancel'
            ? t('home.confirmCancelPregnancy')
            : t('home.confirmStartPregnancy')
        }
        danger={pregnancyDialog === 'cancel'}
        onConfirm={() => void handlePregnancyConfirm()}
        onCancel={() => setPregnancyDialog(null)}
      />
    </>
  );
}
