import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { AppErrorShape } from '../errors/errorCode';
import { useI18n } from '../contexts/useI18n';

interface ErrorBannerProps {
  error?: AppErrorShape | null;
  successMessage?: string | null;
  onDismiss?: () => void;
}

export function ErrorBanner({ error, successMessage, onDismiss }: ErrorBannerProps) {
  const { tError } = useI18n();

  if (!error && !successMessage) {
    return null;
  }

  const isError = Boolean(error);
  const text = error ? tError(error) : successMessage;

  return (
    <div className={isError ? 'banner-error' : 'banner-success'}>
      <div className="banner-content">
        {isError ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
        <span>{text}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="banner-close">
          <X size={16} />
        </button>
      )}
    </div>
  );
}
