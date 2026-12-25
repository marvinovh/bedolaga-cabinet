// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { IndividualServerSubscriptionCard } from './IndividualServerSubscription';

const mocks = vi.hoisted(() => ({
  offer: null as null | { tariff_id: number; status: string; approved_location: string },
  userId: 7,
  get: vi.fn(),
  auto: vi.fn(),
  options: vi.fn(),
  renew: vi.fn(),
}));
vi.mock('@/components/WebBackButton', () => ({ WebBackButton: ({to}: {to: string}) => <a href={to}>Back</a> }));
vi.mock('react-i18next', async (importOriginal) => ({
  ...await importOriginal<typeof import('react-i18next')>(),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ru' } }),
}));
vi.mock('@/components/subscription/purchase/IndividualServerCard', () => ({
  useIndividualServerRequest: () => ({ userId: mocks.userId, availability: 'enabled', query: { data: { request: mocks.offer } } }),
}));
vi.mock('@/api/subscription', () => ({ subscriptionApi: { getSubscriptions: async () => ({ subscriptions: [] }) } }));
vi.mock('@/api/individualServer', () => ({
  individualServerApi: {
    getSubscription: mocks.get, getRenewalOptions: mocks.options,
    renewSubscription: mocks.renew, updateAutopay: mocks.auto,
  },
}));

it('never loads a private subscription without an approved offer', () => {
  const component = render(<QueryClientProvider client={new QueryClient()}>
    <IndividualServerSubscriptionCard />
  </QueryClientProvider>);
  expect(component.container.textContent).toBe('');
  expect(mocks.get).not.toHaveBeenCalled();
  component.unmount();
});

it('preserves ordinary plan on screen and uses exact private ID for renewal and autopay', async () => {
  const end = '2027-01-19T12:00:00Z';
  mocks.offer = { tariff_id: 501, status: 'approved', approved_location: 'Oslo' };
  mocks.get.mockResolvedValue({
    id: 88, tariff_id: 501, status: 'active', end_date: end, subscription_url: 'https://example.test/individual-id',
    autopay_enabled: false, autopay_days_before: 3, price_kopeks: 90000, period_days: 30,
  });
  mocks.options.mockResolvedValue([{ period_days: 30, price_kopeks: 90000 }]);
  mocks.auto.mockResolvedValue({ autopay_enabled: true });
  mocks.renew.mockResolvedValue({ new_end_date: '2027-02-19T12:00:00Z' });
  const component = render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><p>Ordinary plan #13</p><IndividualServerSubscriptionCard /></MemoryRouter>
  </QueryClientProvider>);
  await screen.findByText('Oslo');
  expect(mocks.get.mock.calls[0]?.[0]).toBe(501);
  expect(mocks.auto).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() => expect(mocks.auto).toHaveBeenCalledWith(88, true));
  expect(screen.getByRole('link', { name: 'rv.renew' }).getAttribute('href')).toBe('/subscriptions/88/renew?individualServer=1');
  expect(mocks.renew).not.toHaveBeenCalled();
  expect(screen.getByText('Ordinary plan #13')).toBeTruthy();
  component.unmount();
});

it('separates cached views by account even if the same offer ID is returned', async () => {
  const end = '2027-01-19T12:00:00Z';
  mocks.userId = 41;
  mocks.offer = { tariff_id: 501, status: 'approved', approved_location: 'Oslo' };
  const make = (id: number) => ({
    id, tariff_id: 501, status: 'active', end_date: end, subscription_url: null,
    autopay_enabled: false, autopay_days_before: 3, price_kopeks: 90000, period_days: 30,
  });
  const client = new QueryClient();
  mocks.get.mockResolvedValueOnce(make(120)).mockResolvedValueOnce(make(121));
  const view = () => <QueryClientProvider client={client}><IndividualServerSubscriptionCard /></QueryClientProvider>;
  const component = render(view());
  await screen.findByText('Oslo');
  expect(screen.queryByRole('button', { name: 'rv.renew' })).toBe(null);
  expect((screen.getByRole('switch') as HTMLButtonElement).disabled).toBe(true);
  mocks.userId = 42;
  component.rerender(view());
  expect(screen.queryByText('Oslo')).toBe(null);
  await screen.findByText('Oslo');
  expect(client.getQueryData(['individual-server-subscription', 41, 501])).toEqual(make(120));
  expect(client.getQueryData(['individual-server-subscription', 42, 501])).toEqual(make(121));
  component.unmount();
});
