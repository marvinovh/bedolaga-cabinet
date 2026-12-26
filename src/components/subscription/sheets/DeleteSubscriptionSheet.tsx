import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { subscriptionApi } from '@/api/subscription';
import { TrashIcon } from '@/components/icons';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/primitives/Dialog';
import { useToast } from '@/components/Toast';
import type { SubscriptionsListResponse } from '@/types';
import { getLocalizedApiErrorMessage } from '@/utils/api-error-display';

export function canDeleteSubscription(status: string) {
  return status === 'expired' || status === 'disabled';
}

interface DeleteSubscriptionSheetProps {
  subscription: { id: number; tariff_name?: string | null };
  onDeleted?: () => void;
}

export function DeleteSubscriptionSheet({ subscription, onDeleted }: DeleteSubscriptionSheetProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);

  const deletion = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => subscriptionApi.deleteSubscription(subscription.id),
    onSuccess: async () => {
      const listKey = ['subscriptions-list'];
      await queryClient.cancelQueries({ queryKey: listKey });
      queryClient.setQueryData<SubscriptionsListResponse>(
        listKey,
        (current) =>
          current && {
            ...current,
            subscriptions: current.subscriptions.filter((item) => item.id !== subscription.id),
          },
      );
      void queryClient.invalidateQueries({ queryKey: listKey });
      void queryClient.invalidateQueries({ queryKey: ['subscription'] });
      void queryClient.invalidateQueries({ queryKey: ['trial-info'] });
      setOpen(false);
      showToast({ type: 'success', message: t('subscription.deleteSuccess') });
      onDeleted?.();
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (deletion.isPending) return;
        deletion.reset();
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <button type="button" className="btn-danger w-full cursor-pointer">
          <TrashIcon className="h-4 w-4" aria-hidden="true" />
          {t('subscription.deleteAction')}
        </button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="w-[calc(100%_-_2rem)] max-w-md translate-x-0 translate-y-0 [translate:-50%_-50%]"
      >
        <DialogTitle>{t('subscription.confirmDelete')}</DialogTitle>
        <DialogDescription>
          <span className="mb-1 block break-words font-medium text-dark-100">
            {subscription.tariff_name || t('subscription.defaultName')}
          </span>
          {t('subscription.deleteWarning')}
        </DialogDescription>
        {deletion.isError && (
          <p role="alert" className="text-sm text-error-400">
            {getLocalizedApiErrorMessage(deletion.error, t('subscription.deleteError'), t)}
          </p>
        )}
        <DialogFooter className="gap-2 sm:space-x-0">
          <DialogClose asChild>
            <button
              type="button"
              className="btn-secondary cursor-pointer"
              disabled={deletion.isPending}
            >
              {t('common.cancel')}
            </button>
          </DialogClose>
          <button
            type="button"
            className="btn bg-error-500 font-semibold text-white hover:bg-error-600 focus-visible:ring-error-500 enabled:cursor-pointer"
            disabled={deletion.isPending}
            aria-label={t('subscription.deleteAction')}
            aria-busy={deletion.isPending}
            onClick={() => deletion.mutate()}
          >
            <span className="relative">
              <span className={deletion.isPending ? 'invisible' : undefined}>
                {t('subscription.deleteAction')}
              </span>
              {deletion.isPending && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 m-auto h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
                />
              )}
            </span>
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
