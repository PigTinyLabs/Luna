import { invokeCommand } from './bridge';
import type { UserProfile } from '../types/domain';

export function linkPartner(
  partnerCode: string,
  partnerName?: string
): Promise<UserProfile> {
  return invokeCommand<UserProfile>('link_partner', { partnerCode, partnerName });
}

export function unlinkPartner(): Promise<UserProfile> {
  return invokeCommand<UserProfile>('unlink_partner');
}
