import { Suspense, lazy } from 'react';
import type { ReactElement } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BottomNav } from '../shared/components/BottomNav';
import { ErrorBanner } from '../shared/components/ErrorBanner';
import { useAuth } from '../shared/contexts/useAuth';
import { useI18n } from '../shared/contexts/useI18n';

const AuthPage = lazy(() =>
  import('../features/auth/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const CalendarPage = lazy(() =>
  import('../features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage }))
);
const HomePage = lazy(() =>
  import('../features/home/HomePage').then((m) => ({ default: m.HomePage }))
);
const InsightsPage = lazy(() =>
  import('../features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage }))
);
const LogPage = lazy(() =>
  import('../features/log/LogPage').then((m) => ({ default: m.LogPage }))
);
const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function PrivateRoute({ children }: { children: ReactElement }) {
  const { currentUser } = useAuth();
  if (!currentUser) {
    return <Navigate to="/auth" />;
  }
  return children;
}

function HomeRoute() {
  const { viewingUserId } = useAuth();
  return <HomePage key={viewingUserId} />;
}

function PublicRoute({ children }: { children: ReactElement }) {
  const { currentUser } = useAuth();
  if (currentUser) {
    return <Navigate to="/" />;
  }
  return children;
}

function RouteFallback() {
  const { t } = useI18n();
  return (
    <div className="animate-fade-in">
      <p>{t('common.loading')}</p>
    </div>
  );
}

export function AppRouter() {
  const { startupError } = useAuth();

  return (
    <HashRouter>
      <div className="app-container">
        <div className="content-area">
          <ErrorBanner error={startupError} />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route
                path="/auth"
                element={
                  <PublicRoute>
                    <AuthPage />
                  </PublicRoute>
                }
              />
              <Route
                path="/"
                element={
                  <PrivateRoute>
                    <HomeRoute />
                  </PrivateRoute>
                }
              />
              <Route
                path="/log"
                element={
                  <PrivateRoute>
                    <LogPage />
                  </PrivateRoute>
                }
              />
              <Route
                path="/calendar"
                element={
                  <PrivateRoute>
                    <CalendarPage />
                  </PrivateRoute>
                }
              />
              <Route
                path="/insights"
                element={
                  <PrivateRoute>
                    <InsightsPage />
                  </PrivateRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <PrivateRoute>
                    <SettingsPage />
                  </PrivateRoute>
                }
              />
            </Routes>
          </Suspense>
        </div>
        <BottomNav />
      </div>
    </HashRouter>
  );
}
