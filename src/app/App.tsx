import { AuthProvider } from '../shared/contexts/AuthContext';
import { I18nProvider } from '../shared/contexts/I18nContext';
import { AppRouter } from './Router';
import { ThemeWrapper } from './ThemeWrapper';

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <ThemeWrapper>
          <AppRouter />
        </ThemeWrapper>
      </AuthProvider>
    </I18nProvider>
  );
}
