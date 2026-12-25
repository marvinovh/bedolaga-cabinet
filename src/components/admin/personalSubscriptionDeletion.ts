import { adminUsersApi, type UserSubscriptionInfo } from '@/api/adminUsers';
import { getApiErrorCode } from '@/utils/api-error';

type PersonalDeleteScope = Pick<UserSubscriptionInfo, 'id' | 'can_delete_subscription' | 'individual_server_request_id'>;
type PersonalDeleteTarget = PersonalDeleteScope & Pick<UserSubscriptionInfo, 'is_active' | 'is_trial'>;

export function canDeletePersonalAdminSubscription(sub: PersonalDeleteScope): boolean {
  const requestId = sub.individual_server_request_id ?? 0;
  return sub.can_delete_subscription === true &&
    Number.isSafeInteger(requestId) && requestId > 0 &&
    Number.isSafeInteger(sub.id) && sub.id > 0;
}

export async function deletePersonalAdminSubscription(userId: number, sub: PersonalDeleteTarget) {
  if (!Number.isSafeInteger(userId) || userId <= 0 || !canDeletePersonalAdminSubscription(sub)) {
    return 'unverified' as const;
  }
  try {
    const response = await adminUsersApi.deleteSubscription(userId, sub.id, sub.is_active && !sub.is_trial);
    return response?.status === 'deleted' ? 'deleted' as const : 'unverified' as const;
  } catch (error) {
    if (getApiErrorCode(error) === 'personal_subscription_delete_pending') return 'pending' as const;
    throw error;
  }
}
