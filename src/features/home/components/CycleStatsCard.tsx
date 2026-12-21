import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../../../shared/contexts/useI18n';
import type { CycleSummaryMetrics } from '../../../shared/types/domain';

interface CycleStatsCardProps {
  metrics: CycleSummaryMetrics;
}

export function CycleStatsCard({ metrics }: CycleStatsCardProps) {
  const { t } = useI18n();

  const variationText =
    metrics.minCycleLength === metrics.maxCycleLength
      ? `${metrics.minCycleLength} ${t('common.daysUnit')}`
      : `${metrics.minCycleLength}-${metrics.maxCycleLength} ${t('common.daysUnit')}`;

  return (
    <div style={{ marginBottom: '24px' }}>
      <h2 style={{ marginBottom: '16px' }}>{t('home.myCycleTitle')}</h2>
      <div
        style={{
          background: 'var(--surface)',
          borderRadius: '16px',
          padding: '0 16px',
          boxShadow: 'var(--shadow-sm)',
          border: '1px solid var(--border)',
        }}
      >
        <div
          style={{
            padding: '16px 0',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              {t('home.prevCycleLength')}
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>
              {metrics.previousCycleLength} {t('common.daysUnit')}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: metrics.isPreviousCycleNormal ? '#27ae60' : '#e67e22',
              fontSize: '0.8rem',
              fontWeight: 'bold',
            }}
          >
            {metrics.isPreviousCycleNormal ? (
              <CheckCircle2 size={16} color="#27ae60" />
            ) : (
              <AlertCircle size={16} color="#e67e22" />
            )}
            {metrics.isPreviousCycleNormal ? t('home.normalBadge') : t('home.abnormalBadge')}
          </div>
        </div>

        <div
          style={{
            padding: '16px 0',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              {t('home.prevPeriodLength')}
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>
              {metrics.previousPeriodLength} {t('common.daysUnit')}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: metrics.isPreviousPeriodNormal ? '#27ae60' : '#e67e22',
              fontSize: '0.8rem',
              fontWeight: 'bold',
            }}
          >
            {metrics.isPreviousPeriodNormal ? (
              <CheckCircle2 size={16} color="#27ae60" />
            ) : (
              <AlertCircle size={16} color="#e67e22" />
            )}
            {metrics.isPreviousPeriodNormal ? t('home.normalBadge') : t('home.abnormalBadge')}
          </div>
        </div>

        <div
          style={{
            padding: '16px 0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              {t('home.cycleVariation')}
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{variationText}</div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: metrics.isRegular ? '#27ae60' : '#e67e22',
              fontSize: '0.8rem',
              fontWeight: 'bold',
            }}
          >
            {metrics.isRegular ? (
              <CheckCircle2 size={16} color="#27ae60" />
            ) : (
              <AlertCircle size={16} color="#e67e22" />
            )}
            {metrics.isRegular ? t('home.regularBadge') : t('home.irregularBadge')}
          </div>
        </div>
      </div>
    </div>
  );
}
