// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { IndividualServerHomeNotice } from './IndividualServerHomeNotice';

const mocked = vi.hoisted(() => ({ own: vi.fn(), catalogue: vi.fn(), purchase: vi.fn() }));
vi.mock('@/api/individualServer', () => ({ individualServerApi: { get: mocked.own } }));
vi.mock('@/api/subscription', () => ({ subscriptionApi: { getPurchaseOptions: mocked.catalogue, purchaseTariff: mocked.purchase } }));
vi.mock('@/store/auth', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { id: 7001 } }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ru' } }) }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const request = { status: 'approved', tariff_id: 501, period_days: 60, first_period_prepaid: true };
const offer = { id: 501, is_individual_server: true, is_available: true, first_period_prepaid: true,
  periods: [{ days: 60, price_kopeks: 90000 }] };
function run() {
  const client = new QueryClient();
  return { client, ...render(<QueryClientProvider client={client}><MemoryRouter><IndividualServerHomeNotice /></MemoryRouter></QueryClientProvider>) };
}

it('links the authenticated owner to the exact approved prepaid offer, without purchase', async () => {
  mocked.own.mockResolvedValue({ request });
  mocked.catalogue.mockResolvedValue({ individual_server_tariffs: [offer] });
  run();
  const link = await screen.findByRole('link', { name: 'rv.pick.individual.activate' });
  expect(link.getAttribute('href')).toBe('/subscription/purchase?individualServer=501');
  expect(screen.getByText(/rv.pick.individual.firstPrepaid/)).toBeTruthy();
  expect(mocked.purchase).not.toHaveBeenCalled();
});
it.each(['purchased', 'wrong id', 'cancelled'])('hides the home CTA when %s', async (scenario) => {
  mocked.own.mockResolvedValue({ request: scenario === 'cancelled' ? { ...request, status: 'cancelled' } : request });
  mocked.catalogue.mockResolvedValue({ individual_server_tariffs: [
    { ...offer, id: scenario === 'wrong id' ? 502 : 501, is_purchased: scenario === 'purchased' },
  ] });
  const result = run();
  if (scenario === 'cancelled') {
    await waitFor(() => expect(result.client.getQueryState(['individual-server', 7001])?.status).toBe('success'));
    expect(mocked.catalogue).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(result.client.getQueryState(['individual-server-home-purchase-options', 7001, 501])?.status).toBe('success'));
  }
  expect(result.container.textContent).toBe('');
  expect(mocked.purchase).not.toHaveBeenCalled();
});
