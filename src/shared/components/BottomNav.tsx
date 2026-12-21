import {
  BarChart2,
  Calendar as CalendarIcon,
  Home as HomeIcon,
  PlusCircle,
  Settings as SettingsIcon,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/useAuth';
import { useI18n } from '../contexts/useI18n';

export function BottomNav() {
  const location = useLocation();
  const { currentUser } = useAuth();
  const { t } = useI18n();

  if (!currentUser || location.pathname === '/auth') {
    return null;
  }

  return (
    <nav className="bottom-nav">
      <Link to="/" className={`nav-item ${location.pathname === '/' ? 'active' : ''}`}>
        <HomeIcon size={24} />
        <span>{t('nav.home')}</span>
      </Link>
      <Link
        to="/calendar"
        className={`nav-item ${location.pathname === '/calendar' ? 'active' : ''}`}
      >
        <CalendarIcon size={24} />
        <span>{t('nav.calendar')}</span>
      </Link>
      <Link to="/log" className={`nav-item ${location.pathname === '/log' ? 'active' : ''}`}>
        <PlusCircle size={28} className="text-primary" />
        <span>{t('nav.log')}</span>
      </Link>
      <Link
        to="/insights"
        className={`nav-item ${location.pathname === '/insights' ? 'active' : ''}`}
      >
        <BarChart2 size={24} />
        <span>{t('nav.insights')}</span>
      </Link>
      <Link
        to="/settings"
        className={`nav-item ${location.pathname === '/settings' ? 'active' : ''}`}
      >
        <SettingsIcon size={24} />
        <span>{t('nav.settings')}</span>
      </Link>
    </nav>
  );
}
