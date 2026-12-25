// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInstance } from 'i18next';
import ru from '@/locales/ru.json';
import en from '@/locales/en.json';
import fa from '@/locales/fa.json';
import zh from '@/locales/zh.json';
import { IndividualServerCard, individualServerPayload, isPublicTariffOption } from './IndividualServerCard';
import type { Tariff } from '@/types';

const calls = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn() }));
vi.mock('@/api/individualServer', () => ({ individualServerApi: calls }));
vi.mock('@/store/auth', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { id: 7001 } }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ru' } }),
}));

const request = {
  id: 234, status: 'discussing', requested_location: 'Тестовый город', monthly_budget_rub: 2700,
  approved_location: null, monthly_price_rub: null, tariff_id: null,
  created_at: '2026-12-19T00:00:00Z', updated_at: '2026-12-19T00:00:00Z',
};

function setup(lite = false, tariffs: Tariff[] = [], onCheckout = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}><IndividualServerCard lite={lite} tariffs={tariffs} onCheckout={onCheckout} /></QueryClientProvider>) };
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Персональный сервер', () => {
  it('uses the ordinary card shell and shows locations only when confirmed by the authenticated response', async () => {
    calls.get.mockResolvedValue({
      request: { ...request, status: 'approved', approved_location: 'Oslo', monthly_price_rub: 3400, period_days: 60, traffic_limit_gb: 150, device_limit: 2, standard_locations: ['Finland', 'Germany'] },
    });
    setup();
    const card = await screen.findByRole('button', { name: /rv.pick.individual.title/ });
    expect(card.classList.contains('bento-card')).toBe(true);
    expect(card.textContent).toContain('🖥️');
    expect(card.textContent).toContain('rv.pick.days');
    expect(card.textContent).toContain('subscription.devices');
    expect(card.textContent).toContain('150 common.units.gb');
    expect(card.textContent).toContain('Finland, Germany');
    const status = within(card).getByText('rv.pick.individual.badgeReady');
    expect(status.classList.contains('rv-badge')).toBe(true);
    expect(card.textContent).not.toContain('rv.pick.individual.conditionRenewal');
  });

  it('does not imply Standard coverage when only a legacy approved request is returned', async () => {
    calls.get.mockResolvedValue({ request: { ...request, status: 'approved', approved_location: 'Oslo' }, standard_preview_locations: ['Unverified'] });
    setup(true);
    const card = await screen.findByRole('button', { name: /rv.pick.individual.title/ });
    expect(card.textContent).not.toContain('rv.pick.individual.locationsLabel');
  });

  it('shows a 500-ruble example without pre-filling the amount', async () => {
    expect(ru.rv.pick.individual.budgetExample).toBe('Например, 500 ₽');
    calls.get.mockResolvedValue({ request: null });
    setup();
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const budget = await screen.findByLabelText('rv.pick.individual.budget') as HTMLInputElement;
    expect(budget.placeholder).toBe('rv.pick.individual.budgetExample');
    expect(budget.value).toBe('');
    expect(individualServerPayload('Oslo', '500')).toEqual({ requested_location: 'Oslo', monthly_budget_rub: 500 });
  });

  it('uses shared dialog centering exactly once and does not focus a text input on open', async () => {
    calls.get.mockResolvedValue({ request: null }); setup();
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.style.transform).toContain('translateX(-50%)'));
    expect(dialog.style.transform).toContain('translateY(-50%)');
    expect(dialog.className).not.toContain('[translate:');
    expect(dialog.className).not.toContain('translate-x-0');
    expect(document.activeElement?.tagName).not.toBe('INPUT');
  });

  it('renders nothing and does not retry when the feature returns 404', async () => {
    calls.get.mockRejectedValue({ response: { status: 404 } });
    const mounted = setup();
    await waitFor(() => expect(mounted.client.getQueryState(['individual-server', 7001])?.status).toBe('error'));
    expect(calls.get).toHaveBeenCalledTimes(1);
    expect(mounted.container.textContent).toBe('');
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('retries a transient failure, and hides a cached successful offer on a later 404', async () => {
    calls.get.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValueOnce({ request: null });
    const mounted = setup();
    expect(mounted.container.textContent).toBe('');
    await screen.findByRole('button', { name: /rv.pick.individual.title/ }, { timeout: 3500 });
    expect(calls.get).toHaveBeenCalledTimes(2);
    calls.get.mockRejectedValue({ response: { status: 404 } });
    await act(() => mounted.client.invalidateQueries({ queryKey: ['individual-server', 7001] }));
    await waitFor(() => expect(mounted.container.textContent).toBe(''));
    expect(calls.get).toHaveBeenCalledTimes(3);
  });

  it('allows a new request only after an explicit click on cancelled history, not checkout', async () => {
    calls.get.mockResolvedValue({ request: { ...request, status: 'cancelled', cancellation_reason: 'Unavailable' } });
    setup();
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('Unavailable')).toBeTruthy();
    expect(dialog.queryByRole('button', { name: 'rv.pick.individual.checkout' })).toBe(null);
    expect(dialog.queryByLabelText('rv.pick.individual.budget')).toBe(null);
    fireEvent.click(dialog.getByRole('button', { name: 'rv.pick.individual.newRequest' }));
    expect((dialog.getByLabelText('rv.pick.individual.budget') as HTMLInputElement).value).toBe('');
    expect(calls.create).not.toHaveBeenCalled();
  });

  it.each([
    [422, [{ loc: ['body', 'requested_location'], msg: 'Value error, Enter a city or country name', input: '111' }], 'invalidLocation'],
    [422, [{ loc: ['body', 'monthly_budget_rub'], msg: 'Value error, sensitive budget validation' }], 'invalidBudget'],
    [422, [{ loc: ['body', 'internal_field'], msg: 'sensitive backend details' }], 'submitError'],
    [429, 'Too many requests', 'submitRateLimited'],
  ])('localizes a %d submission failure without echoing server details', async (status, detail, expected) => {
    calls.get.mockResolvedValue({ request: null });
    calls.create.mockRejectedValue({ response: { status, data: { detail } } });
    setup();
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('rv.pick.individual.location'), { target: { value: '111' } });
    fireEvent.change(dialog.getByLabelText('rv.pick.individual.budget'), { target: { value: '111' } });
    fireEvent.click(dialog.getByRole('button', { name: 'rv.pick.individual.submit' }));
    const error = await dialog.findByRole('alert');
    expect(error.textContent).toBe('rv.pick.individual.' + expected);
    expect(error.textContent).not.toContain('requested_location');
    expect(error.textContent).not.toContain('sensitive');
    expect((dialog.getByLabelText('rv.pick.individual.budget') as HTMLInputElement).value).toBe('111');
  });

  it('creates only a discussion request, then shows persisted status and the manager link', async () => {
    calls.get.mockResolvedValue({ request: null });
    calls.create.mockResolvedValue({ request });
    const mounted = setup();
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(await dialog.findByLabelText('rv.pick.individual.location'), { target: { value: ' Тестовый город ' } });
    fireEvent.change(dialog.getByLabelText('rv.pick.individual.budget'), { target: { value: '2700' } });
    const send = dialog.getByRole('button', { name: 'rv.pick.individual.submit' });
    fireEvent.click(send);
    await waitFor(() => expect(calls.create).toHaveBeenCalledTimes(1));
    expect(calls.create.mock.calls[0][0]).toEqual({ requested_location: 'Тестовый город', monthly_budget_rub: 2700 });
    expect(await dialog.findByText('rv.pick.individual.discussing')).toBeTruthy();
    expect(dialog.getByRole('link', { name: 'rv.pick.individual.manager' }).getAttribute('href')).toBe('https://t.me/eande_manager');
    expect(dialog.queryByRole('button', { name: 'rv.pick.individual.submit' })).toBeNull();

    mounted.unmount();
    calls.get.mockResolvedValue({ request });
    setup(true);
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const reloaded = within(await screen.findByRole('dialog'));
    expect(await reloaded.findByText('Тестовый город')).toBeTruthy();
    expect(reloaded.getByText('rv.pick.individual.discussing')).toBeTruthy();
    expect(calls.create).toHaveBeenCalledTimes(1);
  });

  it('opens the existing monthly checkout only for the matching approved catalogue tariff', async () => {
    const offer = { ...request, status: 'approved', tariff_id: 23, monthly_price_rub: 3400 };
    const plan = { id: 23, is_available: true, is_individual_server: true, periods: [{ days: 30, price_kopeks: 340000 }] } as Tariff;
    const onCheckout = vi.fn();
    expect(isPublicTariffOption(plan, 23)).toBe(false);
    expect(isPublicTariffOption({ ...plan, is_individual_server: true }, null)).toBe(false);
    expect(isPublicTariffOption({ ...plan, is_individual_server: false }, 24)).toBe(true);
    calls.get.mockResolvedValue({ request: offer });
    const mounted = setup(false, [{ ...plan, id: 24 }], onCheckout);
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const first = within(await screen.findByRole('dialog'));
    expect(await first.findByText('rv.pick.individual.approved')).toBeTruthy();
    expect(first.queryByRole('button', { name: 'rv.pick.individual.checkout' })).toBeNull();

    mounted.unmount();
    setup(false, [plan], onCheckout);
    fireEvent.click(await screen.findByRole('button', { name: /rv.pick.individual.title/ }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(await dialog.findByRole('button', { name: 'rv.pick.individual.checkout' }));
    expect(onCheckout).toHaveBeenCalledWith(plan, 30);
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('validates whole positive rubles and bounded location on the client', () => {
    for (const budget of ['0', '-1', '1e3', '20.5', '1000001', '']) {
      expect(individualServerPayload('Хельсинки', budget)).toBeNull();
    }
    expect(individualServerPayload('x', '5000')).toBeNull();
    expect(individualServerPayload('x'.repeat(81), '5000')).toBeNull();
    expect(individualServerPayload('  Хельсинки ', '1000000')).toEqual({
      requested_location: 'Хельсинки',
      monthly_budget_rub: 1000000,
    });
  });

  it.each([ru, en, fa, zh])('resolves all labels in real translation resources', async (locale) => {
    const i18n = createInstance();
    await i18n.init({ lng: 'local', fallbackLng: false, resources: { local: { translation: locale } } });
    for (const name of Object.keys(ru.rv.pick.individual)) {
      const key = `rv.pick.individual.${name}`;
      expect(i18n.t(key, { value: '100' })).not.toBe(key);
    }
  });
});
