// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PlatformProvider } from '@/platform';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { RvSubscriptionCard } from '@/components/subscription/RvSubscriptionCard';
import RenewSubscription from '@/pages/RenewSubscription';
import Subscriptions from '@/pages/Subscriptions';
import { ScopedSubscriptionView } from './ScopedSubscriptionView';
import type { SubscriptionListItem } from '@/types';

const mock = vi.hoisted(() => ({ lite: false, own: vi.fn(), details: vi.fn(), scopeAuto: vi.fn(), ordinaryAuto: vi.fn(), ordinaryDetails: vi.fn(), catalogue: vi.fn(), list: vi.fn(), devices: vi.fn(), trial: vi.fn(), options: vi.fn(), renew: vi.fn() }));
vi.mock('@/api/individualServer', () => ({ individualServerApi: {
  get: mock.own, getSubscription: mock.details, updateAutopay: mock.scopeAuto,
  getRenewalOptions: mock.options, renewSubscription: mock.renew,
} }));
vi.mock('@/api/subscription', () => ({ subscriptionApi: { updateAutopay: mock.ordinaryAuto, getSubscription: mock.ordinaryDetails,
  getPurchaseOptions: mock.catalogue, getSubscriptions: mock.list, getDevices: mock.devices, getTrialInfo: mock.trial } }));
vi.mock('@/api/balance', () => ({ balanceApi: { getBalance: async () => ({ balance_kopeks: 100000 }) } }));
vi.mock('@/hooks/useLiteMode', () => ({ useLiteMode: () => ({ lite: mock.lite }) }));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));
vi.mock('@/hooks/useCurrency', () => ({ useCurrency: () => ({ formatAmount: String, currencySymbol: '₽' }) }));
vi.mock('@/store/auth', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { id: 7001 } }) }));
vi.mock('@/components/WebBackButton', () => ({ WebBackButton: ({to}: {to: string}) => <a href={to}>Back</a> }));
vi.mock('react-i18next', async (importOriginal) => ({ ...await importOriginal<typeof import('react-i18next')>(), useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ru' } }),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));
const link = 'https://example.test/own';
const end = '2028-01-19T12:00:00Z';
const id = 88;
const privateRow = { id, tariff_id: 501, tariff_name: 'Private row', status: 'active', end_date: end,
  traffic_limit_gb: 150, traffic_used_gb: 0, device_limit: 2, is_trial: false, autopay_enabled: false,
  subscription_url: link, subscription_crypto_link: null, connected_squads: [],
} as SubscriptionListItem;
const fallback = vi.fn(() => <p>ordinary details</p>);
function setup(initial: string) {
  mock.own.mockResolvedValue({ request: { status: 'approved', tariff_id: 501, approved_location: 'Oslo' } });
  mock.details.mockResolvedValue({
    id, tariff_id: 501, status: 'active', end_date: end, subscription_url: link,
    autopay_enabled: false, autopay_days_before: 3, price_kopeks: 90000, period_days: 60,
  });
  mock.scopeAuto.mockResolvedValue({ autopay_enabled: true });
  mock.ordinaryDetails.mockImplementation(async (requestedId) => ({ subscription: { id: requestedId } }));
  mock.list.mockResolvedValue({ subscriptions: [privateRow], multi_tariff_enabled: false });
  mock.options.mockResolvedValue([{ period_days: 60, price_kopeks: 90000 }]);
  mock.renew.mockResolvedValue({ new_end_date: '2028-03-19T12:00:00Z', amount_paid_kopeks: 90000 });
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}><PlatformProvider><MemoryRouter initialEntries={[initial]}>
    <Routes>
      <Route path="/subscriptions" element={<RvSubscriptionCard sub={privateRow} devicesUsed={0} price={null} individualScope individualVerified individualReady />} />
      <Route path="/subscriptions/:subscriptionId" element={<ScopedSubscriptionView>{fallback()}</ScopedSubscriptionView>} />
      <Route path="/connection" element={<ScopedSubscriptionView connect>{fallback()}</ScopedSubscriptionView>} />
      <Route path="/subscriptions/:subscriptionId/renew" element={<RenewSubscription />} />
    </Routes>
  </MemoryRouter></PlatformProvider></QueryClientProvider>);
}

afterEach(() => { cleanup(); mock.lite = false; vi.clearAllMocks(); });
it('opens the canonical private card once, with scoped autopay and exact verified connect', async () => {
  setup('/subscriptions');
  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() => expect(mock.scopeAuto).toHaveBeenCalledWith(id, true));
  expect(mock.ordinaryAuto).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'rv.connectDevice' }));
  const connect = await screen.findByRole('link', { name: 'rv.subp.connect' });
  expect(connect.getAttribute('href')).toBe(link);
  expect(screen.queryByText('ordinary details')).toBe(null);
  expect(screen.getAllByRole('heading', { name: 'rv.pick.individual.title' })).toHaveLength(1);
  expect(screen.getByRole('heading', { name: 'rv.subp.title' })).toBeTruthy();
  expect(screen.getByText('rv.traffic')).toBeTruthy();
  expect(screen.getByText('rv.devices')).toBeTruthy();
  expect(screen.getAllByText('rv.pick.individual.usageUnavailable').length).toBeGreaterThan(0);
});
it('supports refreshing the old exact private detail URL without generic content', async () => {
  setup('/subscriptions/88');
  await screen.findByText('Oslo');
  expect(screen.queryByText('ordinary details')).toBe(null);
});
it('uses the scoped 60-day renewal on a legacy private renewal deep link', async () => {
  setup('/subscriptions/88/renew');
  const confirm = await screen.findByRole('button', { name: 'subscription.extend' });
  await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(confirm);
  await waitFor(() => expect(mock.options).toHaveBeenCalledWith(id));
  await waitFor(() => expect(mock.renew).toHaveBeenCalledWith(id, expect.any(String), end, 60));
  expect(screen.queryByText('ordinary details')).toBe(null);
});
it('refuses an explicit unrelated private ID and never displays the owned private card on an ordinary detail', async () => {
  const clean = setup('/subscriptions/12?individualServer=1');
  expect(await screen.findByText('subscription.notFound')).toBeTruthy();
  expect(screen.queryByText('Oslo')).toBe(null);
  clean.unmount();
  setup('/subscriptions/12');
  expect(await screen.findByText('ordinary details')).toBeTruthy();
  expect(screen.queryByText('Oslo')).toBe(null);
});

it('sends an old private connection deep link only to its verified configuration', async () => {
  setup('/connection?sub=88');
  expect((await screen.findByRole('link', { name: 'rv.subp.connect' })).getAttribute('href')).toBe(link);
  expect(mock.ordinaryDetails).not.toHaveBeenCalled();
});
it('rejects fallback to a different ordinary ID before rendering any generic actions', async () => {
  const clean = setup('/connection?sub=12');
  mock.ordinaryDetails.mockResolvedValue({ subscription: { id: 33 } });
  expect(await screen.findByText('subscription.notFound')).toBeTruthy();
  expect(screen.queryByText('ordinary details')).toBe(null);
  clean.unmount();
});

it.each([true, false])('keeps only a sole private row in the list (private=%s) and preserves ordinary redirect', async (isPrivate) => {
  const sub = isPrivate ? privateRow : { ...privateRow, id: 89, tariff_id: 7, tariff_name: 'Ordinary row' };
  mock.own.mockResolvedValue({
    request: isPrivate ? { status: 'approved', tariff_id: 501, approved_location: 'Oslo' } : null,
  });
  mock.details.mockResolvedValue({ ...privateRow, period_days: 60, price_kopeks: 90000 });
  mock.list.mockResolvedValue({ subscriptions: [sub], multi_tariff_enabled: false });
  mock.catalogue.mockResolvedValue({ tariffs: [] });
  mock.devices.mockResolvedValue({ total: 0 });
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/subscriptions']}>
    <Routes>
      <Route path="/subscriptions" element={<Subscriptions />} />
      <Route path="/subscriptions/:subscriptionId" element={<p>redirected ordinary</p>} />
    </Routes>
  </MemoryRouter></QueryClientProvider>);
  if (isPrivate) {
    expect(await screen.findByText('rv.pick.individual.title')).toBeTruthy();
    expect(screen.queryByText('redirected ordinary')).toBe(null);
    expect(screen.queryByText('Oslo')).toBe(null);
  } else {
    expect(await screen.findByText('redirected ordinary')).toBeTruthy();
  }
});

it('renders verified private in the shared compact mode and keeps exact scoped activation controls', async () => {
  mock.lite = true;
  setup('/subscriptions/88');
  expect(await screen.findByRole('heading', { name: 'rv.pick.individual.title' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'rv.subp.title' })).toBe(null);
  const connect = screen.getByRole('link', { name: 'lite.action.connect' });
  expect(connect.getAttribute('href')).toBe(link);
  expect(connect.className).toContain('bg-accent-500');
  const more = screen.getByRole('link', { name: 'lite.rows.allSettings' });
  expect(more.getAttribute('href')).toBe('/subscriptions/88?individualServer=1&full=1');
  fireEvent.click(screen.getByRole('link', { name: 'lite.action.renew' }));
  const confirm = await screen.findByRole('button', { name: 'subscription.extend' });
  await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
  expect(mock.options).toHaveBeenCalledWith(id);
  expect(mock.ordinaryDetails).not.toHaveBeenCalled();
});

it('uses only traffic from the exact list row, never another plan or a same-ID wrong tariff', async () => {
  setup('/subscriptions/88');
  mock.list.mockResolvedValue({ subscriptions: [
    { ...privateRow, id: 89, traffic_limit_gb: 808, traffic_used_gb: 37 },
    { ...privateRow, tariff_id: 999, traffic_limit_gb: 909, traffic_used_gb: 39 },
    { ...privateRow, traffic_limit_gb: 150, traffic_used_gb: 25 },
  ] });
  expect(await screen.findByText(/^125[,.]0$/)).toBeTruthy();
  expect(screen.queryByText(/^771[,.]0$/)).toBe(null);
  expect(screen.queryByText(/^870[,.]0$/)).toBe(null);
  expect(screen.getByText('rv.pick.individual.usageUnavailable')).toBeTruthy();
});
