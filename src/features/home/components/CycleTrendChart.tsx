import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../shared/contexts/useI18n';
import { formatIsoDateDisplay } from '../../../shared/i18n';
import type { CycleTrendPoint } from '../../../shared/types/domain';

interface CycleTrendChartProps {
  points: CycleTrendPoint[];
  totalCount: number;
  averageLength: number;
}

const ABNORMAL_THRESHOLD = 5;

export function CycleTrendChart({ points, totalCount, averageLength }: CycleTrendChartProps) {
  const { t, locale } = useI18n();
  const [showInfo, setShowInfo] = useState(false);

  if (points.length < 2) {
    return null;
  }

  const minLen = Math.min(...points.map((p) => p.length));
  const maxLen = Math.max(...points.map((p) => p.length));
  const range = Math.max(maxLen - minLen, 6);
  const paddedMin = minLen - 3;
  const paddedRange = range + 6;

  const svgWidth = 340;
  const svgHeight = 180;
  const padX = 20;
  const padTop = 30;
  const padBottom = 28;
  const chartW = svgWidth - padX * 2;
  const chartH = svgHeight - padTop - padBottom;

  const chartPoints = points.map((pt, i) => {
    const x = padX + (i / (points.length - 1)) * chartW;
    const y = padTop + chartH - ((pt.length - paddedMin) / paddedRange) * chartH;
    const label = pt.isCurrent
      ? t('home.trendNow')
      : formatIsoDateDisplay(pt.startDate, locale, 'd/M');
    return { x, y, label, ...pt };
  });

  const pathD = chartPoints.reduce((acc, pt, i) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = chartPoints[i - 1];
    const cpx1 = prev.x + (pt.x - prev.x) * 0.35;
    const cpx2 = pt.x - (pt.x - prev.x) * 0.35;
    return `${acc} C ${cpx1} ${prev.y} ${cpx2} ${pt.y} ${pt.x} ${pt.y}`;
  }, '');

  const avgY = padTop + chartH - ((averageLength - paddedMin) / paddedRange) * chartH;

  return (
    <div className="card cycle-trend-card">
      <div className="cycle-trend-header">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{t('home.trendTitle')}</h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {t('home.trendSummary', { count: totalCount, days: averageLength })}
          </span>
        </div>
        <Info size={18} style={{ color: 'var(--text-muted)', opacity: 0.6 }} />
      </div>

      <div className="cycle-trend-chart">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} preserveAspectRatio="xMidYMid meet" width="100%">
          <defs>
            <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e84393" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#e84393" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e84393" />
              <stop offset="50%" stopColor="#f8a5c2" />
              <stop offset="100%" stopColor="#e84393" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((frac, i) => {
            const gy = padTop + chartH * (1 - frac);
            return (
              <line
                key={i}
                x1={padX}
                y1={gy}
                x2={svgWidth - padX}
                y2={gy}
                stroke="var(--border)"
                strokeWidth="0.5"
                strokeDasharray="4,4"
                opacity="0.5"
              />
            );
          })}

          {avgY > padTop && avgY < padTop + chartH && (
            <>
              <line
                x1={padX}
                y1={avgY}
                x2={svgWidth - padX}
                y2={avgY}
                stroke="var(--primary)"
                strokeWidth="1.2"
                strokeDasharray="8,4"
                opacity="0.4"
              />
              <rect
                x={svgWidth - padX - 36}
                y={avgY - 10}
                width="40"
                height="16"
                rx="4"
                fill="var(--primary)"
                opacity="0.15"
              />
              <text
                x={svgWidth - padX - 16}
                y={avgY + 1}
                textAnchor="middle"
                fontSize="8"
                fontWeight="600"
                fill="var(--primary)"
                opacity="0.8"
              >
                {t('home.trendAvgShort', { days: averageLength })}
              </text>
            </>
          )}

          <path
            d={`${pathD} L ${chartPoints[chartPoints.length - 1].x} ${padTop + chartH} L ${chartPoints[0].x} ${padTop + chartH} Z`}
            fill="url(#trendGradient)"
          />
          <path
            d={pathD}
            fill="none"
            stroke="url(#lineGradient)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {chartPoints.map((pt, i) => {
            const isHigh = pt.length > averageLength;
            return (
              <g key={i}>
                {pt.isAbnormal && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="14"
                    fill={isHigh ? 'rgba(232,67,147,0.12)' : 'rgba(253,203,110,0.18)'}
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.isAbnormal ? '5' : '4'}
                  fill={pt.isAbnormal ? (isHigh ? '#e84393' : '#fbc531') : '#f8a5c2'}
                  stroke="white"
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y={pt.y - (pt.isAbnormal ? 20 : 12)}
                  textAnchor="middle"
                  fontSize={pt.isAbnormal ? '10' : '9'}
                  fontWeight={pt.isAbnormal ? '800' : '600'}
                  fill={pt.isAbnormal ? (isHigh ? '#e84393' : '#d4850e') : 'var(--text-main)'}
                >
                  {pt.length}
                </text>
                {pt.isAbnormal && (
                  <text
                    x={pt.x}
                    y={pt.y - 30}
                    textAnchor="middle"
                    fontSize="6.5"
                    fontWeight="700"
                    letterSpacing="0.5"
                    fill={isHigh ? '#e84393' : '#d4850e'}
                    opacity="0.85"
                  >
                    {t('home.abnormalBadge')}
                  </text>
                )}
                <text
                  x={pt.x}
                  y={svgHeight - 6}
                  textAnchor="middle"
                  fontSize="9"
                  fill="var(--text-muted)"
                  fontWeight="500"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div
        style={{
          marginTop: '16px',
          background: 'var(--surface)',
          borderRadius: '12px',
          padding: '16px',
          border: '1px solid var(--border)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontWeight: 'bold',
          }}
          onClick={() => setShowInfo(!showInfo)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Info size={18} color="var(--primary)" />
            <span>{t('home.trendLearnMore')}</span>
          </div>
          {showInfo ? (
            <ChevronLeft style={{ transform: 'rotate(90deg)' }} size={18} />
          ) : (
            <ChevronRight style={{ transform: 'rotate(90deg)' }} size={18} />
          )}
        </div>

        {showInfo && (
          <div
            className="animate-fade-in"
            style={{ marginTop: '16px', fontSize: '0.9rem', color: 'var(--text-main)', lineHeight: '1.6' }}
          >
            <p style={{ marginBottom: '12px' }}>
              {t('home.trendDesc', { threshold: ABNORMAL_THRESHOLD })}
            </p>
            <h4 style={{ margin: '12px 0 4px', color: 'var(--primary)', fontSize: '0.95rem' }}>
              {t('home.trendItem1Title')}
            </h4>
            <p>{t('home.trendItem1Desc')}</p>
            <h4 style={{ margin: '12px 0 4px', color: 'var(--primary)', fontSize: '0.95rem' }}>
              {t('home.trendItem2Title')}
            </h4>
            <p>{t('home.trendItem2Desc')}</p>
            <h4 style={{ margin: '12px 0 4px', color: 'var(--primary)', fontSize: '0.95rem' }}>
              {t('home.trendItem3Title')}
            </h4>
            <p>{t('home.trendItem3Desc')}</p>
            <h4 style={{ margin: '12px 0 4px', color: 'var(--primary)', fontSize: '0.95rem' }}>
              {t('home.trendItem4Title')}
            </h4>
            <p>{t('home.trendItem4Desc')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
