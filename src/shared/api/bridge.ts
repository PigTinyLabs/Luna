import { invoke, isTauri } from '@tauri-apps/api/core';
import { createAppError, normalizeError } from '../errors/errorCode';

export async function invokeCommand<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (!isTauri()) {
    throw createAppError('SYS_002');
  }
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw normalizeError(error);
  }
}
