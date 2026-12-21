import { invokeCommand } from './bridge';
import type { LocaleCode, SessionState } from '../types/domain';

export function getSessionState(): Promise<SessionState> {
  return invokeCommand<SessionState>('get_session_state');
}

export function registerUser(
  email: string,
  password: string,
  locale: LocaleCode
): Promise<SessionState> {
  return invokeCommand<SessionState>('register_user', { email, password, locale });
}

export function loginUser(email: string, password: string): Promise<SessionState> {
  return invokeCommand<SessionState>('login_user', { email, password });
}

export function changePassword(newPassword: string): Promise<void> {
  return invokeCommand<void>('change_password', { newPassword });
}

export function logoutUser(): Promise<SessionState> {
  return invokeCommand<SessionState>('logout_user');
}
