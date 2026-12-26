import type { IndividualServerSubscription } from '@/api/individualServer';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { subscriptionApi } from '@/api/subscription';
import { useLiteMode } from '@/hooks/useLiteMode';
import { PageSkeleton } from '@/components/ui/skeleton';
import { ManagePrivateServer, useOwnedIndividualSubscription } from './IndividualServerSubscription';

export function ScopedSubscriptionView({ children, privateRenewal, connect = false }: {
  children: ReactNode; privateRenewal?: (subscription: IndividualServerSubscription) => ReactNode; connect?: boolean;
}) {
  const { t } = useTranslation();
  const { lite } = useLiteMode();
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const [params] = useSearchParams();
  const owned = useOwnedIndividualSubscription();
  const explicit = params.get('individualServer') === '1';
  const rawId = connect ? params.get('sub') : subscriptionId;
  const id = Number(rawId);
  const targetValid = Number.isSafeInteger(id) && id > 0;
  const matches = owned.subscription && owned.subscription.id === id;
  const resolveUnavailablePrivate = targetValid && !explicit && !owned.pending
    && owned.tariffId != null && !owned.subscription;
  const listed = useQuery({
    queryKey: ['individual-server-list-guard', owned.userId],
    queryFn: () => subscriptionApi.getSubscriptions(),
    enabled: resolveUnavailablePrivate,
    retry: false,
  });
  const listedPrivate = resolveUnavailablePrivate && (listed.isError
    || listed.data?.subscriptions.some((row) => row.id === id && row.tariff_id === owned.tariffId));
  const pending = owned.pending || (resolveUnavailablePrivate && listed.isPending);
  const ordinaryAllowed = targetValid && !pending && !explicit && !matches && !listedPrivate;
  const ordinary = useQuery({
    queryKey: ['ordinary-subscription-id-guard', owned.userId, id],
    queryFn: () => subscriptionApi.getSubscription(id),
    enabled: ordinaryAllowed,
    retry: false,
    staleTime: 30_000,
  });
  if (!rawId && !explicit) return children;
  if (pending || (ordinaryAllowed && ordinary.isPending)) return <PageSkeleton />;
  if (ordinaryAllowed && ordinary.isSuccess && ordinary.data.subscription?.id === id) return children;
  if (matches && owned.subscription && privateRenewal) return privateRenewal(owned.subscription);
  if (matches && owned.subscription) return (
    <ManagePrivateServer
      key={String(owned.userId) + ':' + id}
      subscription={owned.subscription} ownerId={owned.userId}
      location={owned.offer?.approved_location ?? owned.offer?.requested_location}
      lite={lite && params.get('full') !== '1'}
      onChange={() => void owned.details.refetch()}
    />
  );
  return (
    <div className="space-y-4">
      <Link to="/subscriptions" className="btn btn-secondary">{t('subscription.backToList')}</Link>
      <p className="bento-card text-sm text-dark-300" role="status">{t('subscription.notFound')}</p>
    </div>
  );
}
