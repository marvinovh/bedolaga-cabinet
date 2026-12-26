import { adminIndividualServers } from '@/api/adminIndividualServers';

export const terminationWords = {
  ru: ['Отменить подписку','Доступ по этой подписке будет отключён. Автопродление выключится. Возврат средств не выполняется.','Подписка отменена','Отмена ещё не завершена. Проверьте статус или повторите попытку.','Не удалось отменить подписку. Обновите страницу и попробуйте ещё раз.'],
  en: ['Cancel subscription','This subscription will lose access and auto-renewal will be disabled. No refund is made.','Subscription cancelled','Cancellation is still pending. Check the status or try again.','Could not cancel the subscription. Refresh the page and try again.'],
  fa: ['لغو اشتراک','دسترسی این اشتراک قطع و تمدید خودکار غیرفعال می‌شود. مبلغ بازپرداخت نمی‌شود.','اشتراک لغو شد','لغو هنوز انجام نشده است. وضعیت را بررسی کنید یا دوباره تلاش کنید.','لغو اشتراک انجام نشد. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.'],
  zh: ['取消订阅','此订阅将停用，自动续费将关闭。不会退款。','订阅已取消','取消仍在处理中，请查看状态或重试。','无法取消订阅，请刷新页面后重试。'],
} as const;

export function isPersonalAdminSubscription(sub: { individual_server_request_id?: number | null; tariff_name?: string | null }) {
  // A legacy name only blocks unsafe generic mutations; it never grants access.
  return (sub.individual_server_request_id != null && sub.individual_server_request_id > 0) ||
    /^(?:индивидуальный|персональный) сервер$/iu.test((sub.tariff_name ?? '').trim());
}

export async function terminatePersonalAdminSubscription(sub: {
  id: number;
  individual_server_request_id?: number | null;
  can_terminate_subscription?: boolean;
  subscription_termination_status?: 'pending' | 'cancelled' | null;
}, safeError: string) {
  const requestId = sub.individual_server_request_id;
  if (sub.can_terminate_subscription !== true || sub.subscription_termination_status === 'cancelled'
    || requestId == null || !Number.isSafeInteger(requestId) || requestId <= 0
    || !Number.isSafeInteger(sub.id) || sub.id <= 0) throw new Error(safeError);
  const result = await adminIndividualServers.terminate(requestId, sub.id).catch(() => null);
  if (!result || result.id !== requestId || result.subscription_id !== sub.id ||
    (result.subscription_termination_status !== 'cancelled' && result.subscription_termination_status !== 'pending'))
    throw new Error(safeError);
  return result.subscription_termination_status;
}
