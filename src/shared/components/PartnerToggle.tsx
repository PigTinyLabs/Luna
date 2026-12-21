import { useAuth } from '../contexts/useAuth';
import { useI18n } from '../contexts/useI18n';

export function PartnerToggle() {
  const { currentUser, usePartnerData, setUsePartnerData } = useAuth();
  const { t } = useI18n();

  const canSwitch =
    Boolean(currentUser?.partnerId) &&
    currentUser?.gender !== 'male' &&
    currentUser?.partnerGender !== 'male';

  if (!canSwitch) {
    return null;
  }

  const partnerName = currentUser?.partnerName || t('partner.defaultName');

  return (
    <div className="partner-toggle">
      <button
        type="button"
        className={`partner-toggle-btn ${!usePartnerData ? 'active-self' : ''}`}
        onClick={() => setUsePartnerData(false)}
      >
        {t('partner.mine')}
      </button>
      <button
        type="button"
        className={`partner-toggle-btn ${usePartnerData ? 'active-partner' : ''}`}
        onClick={() => setUsePartnerData(true)}
      >
        {t('partner.theirs', { name: partnerName })}
      </button>
    </div>
  );
}
