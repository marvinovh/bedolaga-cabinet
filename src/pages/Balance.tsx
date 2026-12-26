import { PromoCodeCard } from '@/components/PromoCodeCard';
import { uiLocale } from '@/utils/uiLocale';
import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams, useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';

import { useAuthStore } from '../store/auth';
import { balanceApi } from '../api/balance';
import { useCurrency } from '../hooks/useCurrency';
import { API } from '../config/constants';
import type { PaginatedResponse, Transaction } from '../types';

import { Card } from '@/components/data-display/Card';
import { Button } from '@/components/primitives/Button';
import { ChevronDownIcon, ChevronRightIcon, CreditCardIcon, WalletIcon } from '@/components/icons';
import { staggerContainer, staggerItem } from '@/components/motion/transitions';
import { isPaidStatus, isFailedStatus } from '../utils/paymentStatus';
import { transactionTypeLabelKey } from '../utils/transactionType';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { TopUpPanel } from '@/components/balance/TopUpPanel';
import { RvShieldIcon } from '@/components/rv';
import { ArrowUpIcon } from '@/components/icons/extended-icons';

export default function Balance() {
  const { t } = useTranslation();
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const { formatAmount, currencySymbol } = useCurrency();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const paymentHandledRef = useRef(false);

  // Fetch balance from API
  const { data: balanceData } = useQuery({
    queryKey: ['balance'],
    queryFn: balanceApi.getBalance,
    staleTime: API.BALANCE_STALE_TIME_MS,
    refetchOnMount: 'always',
  });

  // Refresh user data on mount to sync balance in store
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Handle payment return from payment gateway
  useEffect(() => {
    if (paymentHandledRef.current) return;

    const paymentStatus = searchParams.get('payment') || searchParams.get('status');

    const normalised = paymentStatus?.toLowerCase() ?? '';
    const isSuccess = isPaidStatus(normalised) || searchParams.get('success') === 'true';
    const isFailed = isFailedStatus(normalised);

    if (isSuccess) {
      paymentHandledRef.current = true;
      navigate('/balance/top-up/result?status=success', { replace: true });
    } else if (isFailed) {
      paymentHandledRef.current = true;
      navigate('/balance/top-up/result?status=failed', { replace: true });
    }
  }, [searchParams, navigate]);

  const [transactionsPage, setTransactionsPage] = useState(1);
  const [isHistoryOpen, setIsHistoryOpen] = useState(true);

  const { data: transactions, isLoading } = useQuery<PaginatedResponse<Transaction>>({
    queryKey: ['transactions', transactionsPage],
    queryFn: () => balanceApi.getTransactions({ per_page: 20, page: transactionsPage }),
    placeholderData: (previousData) => previousData,
  });

  const { data: paymentMethods } = useQuery({
    queryKey: ['payment-methods'],
    queryFn: balanceApi.getPaymentMethods,
  });

  // Deferred: only fetch saved cards after payment methods loaded to avoid extra request on first render.
  // The recurrent_enabled flag is cached for 5 min to prevent refetching on every Balance visit.
  const { data: savedCardsData } = useQuery({
    queryKey: ['saved-cards'],
    queryFn: balanceApi.getSavedCards,
    enabled: !!paymentMethods,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <motion.div
      className="space-y-3 lg:space-y-5"
      variants={staggerContainer}
      initial="initial"
      animate="animate"
    >
      <motion.div variants={staggerItem}>
        <h1 className="sr-only">{t('balance.title')}</h1>
      </motion.div>

      {/* Balance Card — flat surface; the giant numeric carries the
          weight. The previous accent gradient + glow leaked accent into
          decoration (DESIGN.md Tunable-but-Scarce Rule) and read as the
          SaaS hero-metric template. */}
      <motion.div variants={staggerItem}>
        <section className="bento-card !p-5 sm:!p-7">
          <div className="rv-num text-[96px] text-dark-100">
            {formatAmount(balanceData?.balance_rubles || 0, 0)}
            <span className="rv-rub">{currencySymbol}</span>
          </div>
        </section>
      </motion.div>

      <motion.div variants={staggerItem}>
        <PromoCodeCard onApplied={() => setTransactionsPage(1)} />
      </motion.div>

      {paymentMethods && paymentMethods.length > 0 && (
        <motion.div variants={staggerItem} initial="initial" animate="animate">
          <TopUpPanel methods={paymentMethods} />
        </motion.div>
      )}

      {/* Transaction History */}
      <motion.div variants={staggerItem}>
        <div>
          <button
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            className="flex w-full items-end justify-between text-left"
          >
            <h2 className="rv-d text-[40px] text-dark-100">{t('rv.history')}</h2>
            <ChevronDownIcon
              className={`mb-2 h-5 w-5 text-dark-400 transition-transform duration-200 ${isHistoryOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <AnimatePresence>
            {isHistoryOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="bento-card mt-3 !px-4 !py-1">
                  {isLoading ? (
                    <SkeletonGroup className="space-y-3">
                      <Skeleton variant="card" count={3} className="h-16" />
                    </SkeletonGroup>
                  ) : transactions?.items && transactions.items.length > 0 ? (
                    <motion.div variants={staggerContainer} initial="initial" animate="animate">
                      {transactions.items.map((tx) => {
                        const isZero = tx.amount_rubles === 0;
                        const isPositive = tx.amount_rubles > 0;
                        const displayAmount = Math.abs(tx.amount_rubles);
                        const sign = isZero ? '' : isPositive ? '+' : '-';

                        return (
                          <motion.div key={tx.id} variants={staggerItem} className="rv-row">
                            <span className="rv-ic !rounded-full">
                              {isPositive ? <ArrowUpIcon className="h-5 w-5" /> : <RvShieldIcon />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold leading-tight text-dark-100 [overflow-wrap:anywhere]">
                                {tx.description || t(transactionTypeLabelKey(tx.type))}
                              </div>
                              <div className="mt-0.5 text-[13px] text-dark-400">
                                {new Date(tx.created_at).toLocaleString(uiLocale(), {
                                  day: 'numeric',
                                  month: 'long',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            </div>
                            <div
                              className={`shrink-0 whitespace-nowrap text-[17px] font-bold ${isZero ? 'text-dark-400' : isPositive ? 'text-accent-400' : 'text-dark-100'}`}
                            >
                              {sign === '-' ? '−' : sign}
                              {formatAmount(displayAmount, displayAmount % 1 === 0 ? 0 : 2)}
                              {'\u00A0'}
                              {currencySymbol}
                            </div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  ) : (
                    <div className="py-12 text-center">
                      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-linear-lg bg-dark-800">
                        <WalletIcon className="h-8 w-8 text-dark-500" />
                      </div>
                      <div className="text-dark-400">{t('balance.noTransactions')}</div>
                    </div>
                  )}

                  {transactions && transactions.pages > 1 && (
                    // Три колонки: «Далее» не уезжает отдельной строкой на всю ширину.
                    <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm text-dark-500">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setTransactionsPage((prev) => Math.max(1, prev - 1))}
                        disabled={transactions.page <= 1}
                      >
                        {t('common.back')}
                      </Button>
                      <div className="whitespace-nowrap text-center">
                        {t('balance.page', {
                          current: transactions.page,
                          total: transactions.pages,
                        })}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setTransactionsPage((prev) =>
                            transactions.pages ? Math.min(transactions.pages, prev + 1) : prev + 1,
                          )
                        }
                        disabled={transactions.page >= transactions.pages}
                      >
                        {t('common.next')}
                      </Button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Payment Methods — self-animated: mounts after its query resolves, when
          the parent stagger orchestration has already finished and would leave
          it stuck at opacity 0 */}
      {/* Saved Cards Navigation — self-animated: mounts after its query resolves
          (see Payment Methods above) */}
      {savedCardsData?.recurrent_enabled && (
        <motion.div variants={staggerItem} initial="initial" animate="animate">
          <Card interactive onClick={() => navigate('/balance/saved-cards')}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CreditCardIcon className="h-5 w-5 text-dark-400" />
                <span className="font-medium text-dark-100">{t('balance.savedCards.title')}</span>
              </div>
              <ChevronRightIcon className="h-5 w-5 text-dark-400" />
            </div>
          </Card>
        </motion.div>
      )}
    </motion.div>
  );
}
