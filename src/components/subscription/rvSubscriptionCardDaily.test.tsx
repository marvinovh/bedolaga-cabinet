// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { ToastProvider } from '@/components/Toast';
import type { SubscriptionListItem } from '@/types';
import { RvSubscriptionCard } from './RvSubscriptionCard';

const { togglePause } = vi.hoisted(() => ({ togglePause: vi.fn() }));
vi.mock('@/api/subscription', () => ({ subscriptionApi: { togglePause } }));
vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

const daily: SubscriptionListItem = {
  id: 42,
  status: 'active',
  tariff_id: 1,
  tariff_name: 'Daily',
  traffic_limit_gb: 0,
  traffic_used_gb: 0,
  device_limit: 1,
  end_date: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  subscription_url: null,
  subscription_crypto_link: null,
  is_trial: false,
  is_daily: true,
  is_daily_paused: false,
  autopay_enabled: false,
  connected_squads: [],
};

function PurchaseRoute() {
  return <div>{useLocation().search}</div>;
}

function renderCard(sub: SubscriptionListItem) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <Routes>
            <Route
              path="/"
              element={<RvSubscriptionCard sub={sub} devicesUsed={0} price={null} />}
            />
            <Route path="/subscription/purchase" element={<PurchaseRoute />} />
            <Route path="/subscriptions/42/renew" element={<div>Renew daily plan</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  togglePause.mockReset();
});

it('offers explicit pause when the paid day ends within hours and shows failures', async () => {
  togglePause.mockRejectedValueOnce(new Error('Pause failed'));
  renderCard(daily);
  fireEvent.click(screen.getByRole('button', { name: 'subscription.pause.pauseBtn' }));
  await waitFor(() => expect(togglePause).toHaveBeenCalledWith(42, true));
  expect((await screen.findByRole('alert')).textContent).toContain('Pause failed');
});

it('shows a paused state and opens the existing resume screen', () => {
  renderCard({ ...daily, is_daily_paused: true });
  expect(screen.getByText('subscription.pause.paused')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'subscription.pause.resumeBtn' }));
  expect(screen.getByText('Renew daily plan')).toBeTruthy();
  expect(togglePause).not.toHaveBeenCalled();
});

it.each(['trial', 'expired'])('opens paid plans for a trial with status %s', (status) => {
  renderCard({ ...daily, status, is_trial: true, is_daily: false });

  fireEvent.click(screen.getByRole('button', { name: 'subscription.trialUpgrade.buyPaidPlan' }));

  expect(screen.getByText('?subscriptionId=42')).toBeTruthy();
});
