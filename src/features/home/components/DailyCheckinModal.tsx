import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../../../shared/contexts/useI18n';

interface DailyCheckinModalProps {
  onClose: () => void;
}

export function DailyCheckinModal({ onClose }: DailyCheckinModalProps) {
  const navigate = useNavigate();
  const { t } = useI18n();

  return createPortal(
    <div className="modal-overlay">
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: '400px',
          position: 'relative',
          padding: '30px 24px',
          textAlign: 'center',
          marginBottom: 0,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'var(--surface)',
            borderRadius: '50%',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-muted)',
          }}
        >
          <X size={20} />
        </button>

        <h2 style={{ fontSize: '1.8rem', color: 'var(--text-main)', margin: '0 0 16px 0' }}>
          {t('home.checkinTitle')} 👋
        </h2>

        <p style={{ fontSize: '1rem', lineHeight: 1.5, marginBottom: '28px' }}>
          {t('home.checkinBody')}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <button
            type="button"
            className="btn-primary"
            style={{ width: '100%', padding: '14px', fontSize: '1.05rem', fontWeight: 'bold' }}
            onClick={() => {
              onClose();
              navigate('/log');
            }}
          >
            {t('home.checkinNow')}
          </button>

          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', padding: '14px', fontSize: '1rem', background: 'transparent' }}
            onClick={onClose}
          >
            {t('home.checkinLater')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
