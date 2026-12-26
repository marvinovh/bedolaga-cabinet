import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { subscriptionApi } from '@/api/subscription';
import { findIndividualOffer, useIndividualServerRequest } from './IndividualServerCard';

export function IndividualServerHomeNotice() {
  const { t, i18n } = useTranslation();
  const { userId, query, availability } = useIndividualServerRequest();
  const request = availability === 'enabled' ? query.data?.request : null;
  const projection = useQuery({
    queryKey: ['individual-server-home-purchase-options', userId, request?.tariff_id],
    queryFn: () => subscriptionApi.getPurchaseOptions(),
    enabled: userId != null && request?.status === 'approved' && request.tariff_id != null,
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const result = projection.isSuccess ? projection.data : null;
  const offer = findIndividualOffer(request, result && 'individual_server_tariffs' in result
    ? result.individual_server_tariffs ?? [] : []);
  if (!offer || projection.isFetching) return null;
  const prepaid = offer.tariff.first_period_prepaid === true;
  const value = (offer.period.price_kopeks / 100).toLocaleString(i18n.language);
  return (
    <section className="bento-card mb-4 flex flex-wrap items-center justify-between gap-3 !p-4">
      <div className="min-w-0">
        <h2 className="text-base font-bold text-dark-100">
          <span aria-hidden="true">🖥️</span>{' '}{t('rv.pick.individual.offerReady')}
        </h2>
        <p className="mt-1 text-[14px] text-dark-400">
          {prepaid ? t('rv.pick.individual.firstPrepaid') : t('rv.pick.individual.rubAmount', { value })}
          {' / '}{t('rv.pick.days', { count: offer.period.days })}
        </p>
      </div>
      <Link to={'/subscription/purchase?individualServer=' + offer.tariff.id} className="btn btn-primary shrink-0">
        {t(prepaid ? 'rv.pick.individual.activate' : 'rv.pick.individual.checkout')}
      </Link>
    </section>
  );
}
