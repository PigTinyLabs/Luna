import {
  AlertTriangle,
  BarChart2,
  CheckCircle,
  ChevronDown,
  Clock,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { deleteCycle, getInsightsReport } from '../../shared/api/cycle';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { ErrorBanner } from '../../shared/components/ErrorBanner';
import { PartnerToggle } from '../../shared/components/PartnerToggle';
import { useAuth } from '../../shared/contexts/useAuth';
import { useI18n } from '../../shared/contexts/useI18n';
import type { AppErrorShape } from '../../shared/errors/errorCode';
import { normalizeError } from '../../shared/errors/errorCode';
import { formatIsoDateDisplay, resolveOptionLabel, toLocalIsoDate } from '../../shared/i18n';
import type { CycleHistoryBar, InsightsReport } from '../../shared/types/domain';

export function InsightsPage() {
  const { currentUser, viewingUserId, usePartnerData } = useAuth();
  const { t, locale } = useI18n();
  const [report, setReport] = useState<InsightsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [cycleToDelete, setCycleToDelete] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | 'recent'>('recent');
  const [error, setError] = useState<AppErrorShape | null>(null);

  const isReadOnly = currentUser?.gender === 'male' || usePartnerData;
  const todayIso = toLocalIsoDate(new Date());

  const loadReport = useCallback(async () => {
    if (!viewingUserId) return;
    setLoading(true);
    try {
      const next = await getInsightsReport({
        targetUserId: viewingUserId,
        today: todayIso,
      });
      setReport(next);
      setError(null);
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  }, [viewingUserId, todayIso]);

  useEffect(() => {
    let active = true;
    const fetchReport = async () => {
      if (!viewingUserId) return;
      try {
        const next = await getInsightsReport({
          targetUserId: viewingUserId,
          today: todayIso,
        });
        if (!active) return;
        setReport(next);
        setError(null);
      } catch (err) {
        if (active) setError(normalizeError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchReport();
    return () => {
      active = false;
    };
  }, [viewingUserId, todayIso]);

  const confirmDelete = async () => {
    if (!cycleToDelete) return;
    try {
      await deleteCycle(cycleToDelete);
      setCycleToDelete(null);
      await loadReport();
    } catch (err) {
      setError(normalizeError(err));
      setCycleToDelete(null);
    }
  };

  if (loading) {
    return (
      <div className="animate-fade-in">
        <p>{t('insights.loading')}</p>
      </div>
    );
  }

  if (!report || !report.prediction || report.recordedCyclesCount === 0) {
    return (
      <div className="animate-fade-in">
        <PartnerToggle />
        <ErrorBanner error={error} onDismiss={() => setError(null)} />
        <h1>{t('insights.title')}</h1>
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <BarChart2 size={48} style={{ color: 'var(--primary)', marginBottom: '16px' }} />
          <h3>{t('insights.emptyTitle')}</h3>
          <p>{t('insights.emptyDesc')}</p>
        </div>
      </div>
    );
  }

  const { prediction, healthScore, recordedCyclesCount, historyBars, topSymptoms, topMoods } =
    report;
  const maxBarLen = historyBars.length > 0 ? Math.max(...historyBars.map((c) => c.length)) : 28;

  const groupedHistory = historyBars.reduce<Record<number, CycleHistoryBar[]>>((acc, item) => {
    if (!acc[item.year]) acc[item.year] = [];
    acc[item.year].push(item);
    return acc;
  }, {});

  const sortedYears = Object.keys(groupedHistory)
    .map(Number)
    .sort((a, b) => b - a);
  const displayYears = selectedYear === 'recent' ? sortedYears.slice(0, 2) : [selectedYear];

  const confidenceDisplay =
    prediction.confidence === 'high'
      ? `🟢 ${t('insights.confidenceHigh')}`
      : prediction.confidence === 'medium'
        ? `🟡 ${t('insights.confidenceMedium')}`
        : `🔴 ${t('insights.confidenceLow')}`;

  return (
    <>
      <div className="animate-fade-in">
        <PartnerToggle />
        <ErrorBanner error={error} onDismiss={() => setError(null)} />

        <h1>{t('insights.title')}</h1>

        <div className="card" style={{ textAlign: 'center', marginBottom: '16px' }}>
          <h2 style={{ marginBottom: '8px' }}>{t('insights.healthScoreTitle')}</h2>
          <div
            style={{
              width: '120px',
              height: '120px',
              borderRadius: '50%',
              margin: '0 auto 16px',
              background: `conic-gradient(var(--primary) ${healthScore * 3.6}deg, var(--surface) 0deg)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div
              style={{
                width: '90px',
                height: '90px',
                borderRadius: '50%',
                background: 'var(--background)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'column',
              }}
            >
              <span style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'var(--primary)' }}>
                {healthScore}
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>/ 100</span>
            </div>
          </div>
          <p style={{ fontSize: '0.9rem' }}>{t('insights.healthScoreDesc')}</p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          <div className="card" style={{ textAlign: 'center', padding: '16px', marginBottom: 0 }}>
            <TrendingUp size={24} style={{ color: 'var(--primary)', marginBottom: '8px' }} />
            <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'var(--primary)' }}>
              {prediction.averageCycleLength}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {t('insights.avgCycleLabel')}
            </div>
          </div>
          <div className="card" style={{ textAlign: 'center', padding: '16px', marginBottom: 0 }}>
            <Clock size={24} style={{ color: 'var(--secondary)', marginBottom: '8px' }} />
            <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'var(--secondary)' }}>
              {recordedCyclesCount}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {t('insights.recordedCyclesLabel')}
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: '16px' }}>
          <h2>{t('insights.regularityTitle')}</h2>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px',
              borderRadius: '8px',
              background: prediction.isIrregular
                ? 'rgba(253,203,110,0.2)'
                : 'rgba(46,204,113,0.1)',
            }}
          >
            {prediction.isIrregular ? (
              <AlertTriangle size={28} color="#f39c12" />
            ) : (
              <CheckCircle size={28} color="#27ae60" />
            )}
            <div>
              <div style={{ fontWeight: 'bold' }}>
                {prediction.isIrregular
                  ? t('insights.irregularTitle')
                  : t('insights.regularTitle')}
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                {prediction.isIrregular
                  ? t('insights.irregularDesc')
                  : t('insights.regularDesc')}
              </div>
            </div>
          </div>
          <p style={{ marginTop: '12px', fontSize: '0.85rem' }}>
            {t('insights.accuracyPrefix')} {confidenceDisplay}
          </p>
        </div>

        <div className="card" style={{ marginBottom: '16px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginBottom: '12px',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ margin: 0 }}>{t('insights.cycleLengthTitle')}</h2>
              <div style={{ position: 'relative' }}>
                <select
                  value={selectedYear}
                  onChange={(e) =>
                    setSelectedYear(e.target.value === 'recent' ? 'recent' : Number(e.target.value))
                  }
                  style={{
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    padding: '6px 32px 6px 14px',
                    borderRadius: '20px',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  <option value="recent">{t('insights.recentFilter')}</option>
                  {sortedYears.map((y) => (
                    <option key={y} value={y}>
                      {t('insights.yearLabel', { year: y })}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none',
                    color: 'var(--text-muted)',
                  }}
                />
              </div>
            </div>
            <span
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                fontWeight: 'bold',
                letterSpacing: '0.05em',
              }}
            >
              {t('insights.avgBadge', { days: prediction.averageCycleLength })}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {displayYears.map((year) => (
              <div key={year}>
                <h3
                  style={{
                    fontSize: '0.9rem',
                    color: 'var(--text-muted)',
                    marginBottom: '12px',
                    borderBottom: '1px solid var(--border)',
                    paddingBottom: '4px',
                  }}
                >
                  {t('insights.yearLabel', { year })}
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {(groupedHistory[year] || []).map((bar) => (
                    <div key={bar.id}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '6px',
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {bar.isCurrent && (
                            <span
                              style={{
                                fontWeight: 'bold',
                                color: 'var(--text-main)',
                                fontSize: '0.75rem',
                              }}
                            >
                              {t('insights.currentCyclePrefix')}{' '}
                            </span>
                          )}
                          {formatIsoDateDisplay(bar.startDate, locale, 'd/M')} –{' '}
                          {formatIsoDateDisplay(bar.endDate, locale, 'd/M')}
                        </div>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => setCycleToDelete(bar.id)}
                            style={{ color: 'var(--text-muted)', padding: '4px' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          style={{
                            flex: 1,
                            height: '24px',
                            borderRadius: '12px',
                            background: 'var(--border)',
                            position: 'relative',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              height: '100%',
                              width: `${(bar.length / maxBarLen) * 100}%`,
                              borderRadius: '12px',
                              background: bar.isCurrent
                                ? 'linear-gradient(90deg, #e84393, #f8a5c2)'
                                : 'linear-gradient(90deg, #e84393aa, #f8a5c266)',
                              minWidth: '48px',
                              transition: 'width 0.4s ease',
                            }}
                          />
                        </div>
                        <span style={{ fontWeight: 'bold', fontSize: '0.95rem', minWidth: '64px', textAlign: 'right' }}>
                          {bar.length} {t('common.daysUnit')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {(topSymptoms.length > 0 || topMoods.length > 0) && (
          <div className="card" style={{ marginBottom: '16px' }}>
            <h2>{t('insights.physicalMentalTitle')}</h2>
            <p style={{ fontSize: '0.85rem', marginBottom: '16px' }}>
              {t('insights.physicalMentalDesc')}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <h3
                  style={{
                    fontSize: '0.9rem',
                    marginBottom: '12px',
                    color: 'var(--primary)',
                    borderBottom: '1px solid var(--border)',
                    paddingBottom: '4px',
                  }}
                >
                  {t('log.symptomsTitle')}
                </h3>
                {topSymptoms.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {topSymptoms.map((item) => (
                      <div
                        key={item.key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.85rem',
                          background: 'var(--background)',
                          padding: '6px 8px',
                          borderRadius: '4px',
                        }}
                      >
                        <span>{resolveOptionLabel(locale, 'log.symptoms', item.key)}</span>
                        <span style={{ fontWeight: 'bold', color: 'var(--text-muted)' }}>
                          {t('common.timesUnit', { count: item.count })}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {t('insights.noRecordData')}
                  </span>
                )}
              </div>

              <div>
                <h3
                  style={{
                    fontSize: '0.9rem',
                    marginBottom: '12px',
                    color: 'var(--secondary)',
                    borderBottom: '1px solid var(--border)',
                    paddingBottom: '4px',
                  }}
                >
                  {t('log.moodTitle')}
                </h3>
                {topMoods.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {topMoods.map((item) => (
                      <div
                        key={item.key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.85rem',
                          background: 'var(--background)',
                          padding: '6px 8px',
                          borderRadius: '4px',
                        }}
                      >
                        <span>{resolveOptionLabel(locale, 'log.moods', item.key)}</span>
                        <span style={{ fontWeight: 'bold', color: 'var(--text-muted)' }}>
                          {t('common.timesUnit', { count: item.count })}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {t('insights.noRecordData')}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <h2>{t('insights.nextPredictionsTitle')}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-muted)' }}>🩸 {t('insights.nextPeriod')}</span>
              <span style={{ fontWeight: 'bold', color: 'var(--primary)' }}>
                {formatIsoDateDisplay(prediction.nextPeriodStart, locale)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-muted)' }}>🥚 {t('insights.ovulationDate')}</span>
              <span style={{ fontWeight: 'bold', color: 'var(--secondary)' }}>
                {formatIsoDateDisplay(prediction.ovulationDate, locale)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-muted)' }}>🌸 {t('insights.fertileWindow')}</span>
              <span style={{ fontWeight: 'bold', color: '#f8a5c2' }}>
                {formatIsoDateDisplay(prediction.fertileWindowStart, locale, 'dd/MM')} –{' '}
                {formatIsoDateDisplay(prediction.fertileWindowEnd, locale, 'dd/MM')}
              </span>
            </div>
          </div>
        </div>

        <div
          className="card"
          style={{ marginTop: '20px', background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle size={20} color="var(--primary)" />
            {t('insights.knowledgeTitle')}
          </h2>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.6' }}>
            <p>{t('insights.knowledge1')}</p>
            <p style={{ marginTop: '8px' }}>{t('insights.knowledge2')}</p>
            <p style={{ marginTop: '8px' }}>{t('insights.knowledge3')}</p>
            <p style={{ marginTop: '8px' }}>{t('insights.knowledge4')}</p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(cycleToDelete)}
        title={t('insights.deleteConfirmTitle')}
        description={t('insights.deleteConfirmDesc')}
        confirmLabel={t('common.delete')}
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setCycleToDelete(null)}
      />
    </>
  );
}
