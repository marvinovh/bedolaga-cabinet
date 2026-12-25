import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { subscriptionApi, type DeviceApprovalRequest } from '@/api/subscription';
import { PhoneIcon } from '@/components/icons';
import { Button } from '@/components/primitives/Button';
import { Switch } from '@/components/primitives/Switch';
import { useHaptic } from '@/platform';

type ApprovalAction =
  | { kind: 'setting'; enabled: boolean }
  | { kind: 'decision'; id: string; decision: 'approve' | 'reject' };

export function DeviceApprovalPanel({ subscriptionId, enabled, requests }: {
  subscriptionId: number;
  enabled: boolean;
  requests: DeviceApprovalRequest[];
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const detailsId = useId();
  const queryClient = useQueryClient();
  const haptic = useHaptic();
  const approvalMutation = useMutation({
    mutationFn: (action: ApprovalAction) =>
      action.kind === 'setting'
        ? subscriptionApi.setDeviceApproval(subscriptionId, action.enabled)
        : subscriptionApi.decideDeviceApproval(subscriptionId, action.id, action.decision),
    onSuccess: () => haptic.notification('success'),
    onError: () => haptic.notification('error'),
    // Server state is authoritative (a request may have already been handled in Telegram).
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['devices', subscriptionId], exact: true });
    },
  });

  return (
    <section className="mb-4 space-y-3" aria-labelledby={headingId}>
      <div className="rv-row !flex-nowrap !px-0">
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="text-sm font-bold text-dark-100">
            {t('subscription.deviceApprovalTitle')}
          </h3>
          <p id={detailsId} className="mt-1 text-[13px] text-dark-400">
            {t('subscription.deviceApprovalDescription')}
          </p>
        </div>
        <Switch type="button" aria-labelledby={headingId} aria-describedby={detailsId}
          checked={enabled} disabled={approvalMutation.isPending}
          onCheckedChange={(checked) => approvalMutation.mutate({ kind: 'setting', enabled: checked })}
        />
      </div>
      {approvalMutation.isError && (
        <p role="alert" className="text-sm text-[var(--rv-bad)]">{t('subscription.deviceApprovalError')}</p>
      )}
      {enabled && (
        <div>
          <h4 className="text-sm font-bold text-dark-100">{t('subscription.deviceApprovalPending')}</h4>
          {requests.length === 0 && (
            <p className="mt-2 text-[13px] text-dark-400">{t('subscription.deviceApprovalEmpty')}</p>
          )}
          {requests.map((request) => {
            const name = request.display_name || request.platform || t('subscription.hwidUnknownDevice');
            return (
              <div key={request.id} className="rv-row !flex-wrap !px-0 gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="rv-ic"><PhoneIcon className="h-5 w-5" /></span>
                  <div className="min-w-0">
                    <div className="break-words text-base font-bold text-dark-100">{name}</div>
                    {request.platform && request.platform !== name && (
                      <span className="text-[13px] text-dark-400">{request.platform}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" aria-label={t('subscription.deviceApprovalRejectNamed', { name })}
                    disabled={approvalMutation.isPending}
                    onClick={() => approvalMutation.mutate({ kind: 'decision', id: request.id, decision: 'reject' })}
                  >{t('subscription.deviceApprovalReject')}</Button>
                  <Button type="button" size="sm" aria-label={t('subscription.deviceApprovalAcceptNamed', { name })}
                    disabled={approvalMutation.isPending}
                    onClick={() => approvalMutation.mutate({ kind: 'decision', id: request.id, decision: 'approve' })}
                  >{t('subscription.deviceApprovalAccept')}</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
