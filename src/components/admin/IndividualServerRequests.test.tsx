// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminIndividualServers, type IndividualServerRequest } from '@/api/adminIndividualServers';
import { IndividualServerRequests, individualServerTerms } from './IndividualServerRequests';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ru' } }) }));
vi.mock('./../ui/BentoCard', () => ({ BentoCard: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('./../ui/ResponsiveSheet', () => ({
  ResponsiveSheet: ({ children, title }: { children: React.ReactNode; title: string }) => (
    <div role="dialog" aria-label={title}>{children}</div>
  ),
}));
vi.mock('@/api/adminIndividualServers', () => ({
  adminIndividualServers: { list: vi.fn(), servers: vi.fn(), approve: vi.fn(), cancel: vi.fn() },
}));

const discussing: IndividualServerRequest = {
  id: 21, user_id: 50, status: 'discussing', requested_location: 'Осло', monthly_budget_rub: 700,
  approved_location: null, monthly_price_rub: null, tariff_id: null,
  created_at: '2026-12-19T10:00:00Z', updated_at: '2026-12-19T10:00:00Z',
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('individual server requests in Tariffs', () => {
  it('only accepts whole ₽ and selected available server groups', () => {
    expect(individualServerTerms(' Осло ', '1250', ['a', 'a', 'b'], ['a', 'b'])).toEqual({
      location: 'Осло', monthly_price_rub: 1250, squad_ids: ['a', 'b'],
      period_days: 30, traffic_limit_gb: 0, device_limit: 1, first_period_prepaid: false,
    });
    for (const price of ['', '0', '-1', '1.5', '2e3', '1000001']) {
      expect(individualServerTerms('Осло', price, ['a'], ['a'])).toBeNull();
    }
    expect(individualServerTerms('Осло', '100', ['forged'], ['a'])).toBeNull();
    expect(individualServerTerms('Осло', '100', [], ['a'])).toBeNull();
    expect(individualServerTerms(' ', '100', ['a'], ['a'])).toBeNull();
  });

  it('hides the panel while availability is unconfirmed or the feature is off', async () => {
    vi.mocked(adminIndividualServers.list).mockRejectedValue({ response: { status: 404 } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}><MemoryRouter><IndividualServerRequests /></MemoryRouter></QueryClientProvider>,
    );
    expect(screen.queryByRole('heading')).toBeNull();
    await waitFor(() => expect(client.getQueryCache().getAll()[0]?.state.status).toBe('error'));
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps a request awaiting discussion until an explicit approval with all terms', async () => {
    const agreed: IndividualServerRequest = {
      ...discussing, status: 'approved', approved_location: 'Осло, Норвегия', monthly_price_rub: 850,
    };
    vi.mocked(adminIndividualServers.list).mockResolvedValueOnce({ requests: [discussing], total: 1 })
      .mockResolvedValue({ requests: [agreed], total: 1 });
    vi.mocked(adminIndividualServers.servers).mockResolvedValue([
      { id: 10, squad_uuid: 'trusted-squad-id', display_name: 'Норвегия #1', country_code: 'NO' },
    ]);
    vi.mocked(adminIndividualServers.approve).mockResolvedValue(agreed);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}><MemoryRouter><IndividualServerRequests /></MemoryRouter></QueryClientProvider>,
    );
    expect(await screen.findByText('Обсуждается')).toBeTruthy();
    expect(screen.getByText('Запрошенная локация: Осло')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Согласовать условия' }));
    expect(adminIndividualServers.approve).not.toHaveBeenCalled();
    const available = await screen.findByRole('button', { name: /Норвегия #1/ });
    fireEvent.click(available);
    fireEvent.change(screen.getByLabelText('Согласованная локация'), { target: { value: 'Осло, Норвегия' } });
    fireEvent.change(screen.getByLabelText('Цена за весь период, ₽'), { target: { value: '850' } });
    const prepaid = screen.getByRole('checkbox', { name: 'Первый период уже оплачен' }) as HTMLInputElement;
    expect(prepaid.checked).toBe(false);
    fireEvent.change(screen.getByLabelText('Срок, дней'), { target: { value: '60' } });
    fireEvent.change(screen.getByLabelText('Количество устройств'), { target: { value: '3' } });
    fireEvent.click(screen.getByLabelText('Безлимитный трафик'));
    fireEvent.change(screen.getByLabelText('Трафик, ГБ'), { target: { value: '200' } });
    fireEvent.click(prepaid);
    expect(screen.getByText('Оплата покрывает весь выбранный период (дней): 60')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Согласовать предложение' }));
    await waitFor(() => expect(adminIndividualServers.approve).toHaveBeenCalledOnce());
    expect(adminIndividualServers.approve).toHaveBeenCalledWith(21, {
      location: 'Осло, Норвегия', monthly_price_rub: 850, squad_ids: ['trusted-squad-id'],
      period_days: 60, traffic_limit_gb: 200, device_limit: 3, first_period_prepaid: true,
    });
    expect(await screen.findByText('Согласовано')).toBeTruthy();
  });
  it('shows cancellation only for an eligible request, requires confirmation, and retains history', async () => {
    const eligible = { ...discussing, status: 'approved' as const, can_cancel: true };
    const locked = { ...eligible, id: 22, can_cancel: false };
    const cancelled = { ...eligible, status: 'cancelled' as const, can_cancel: false, cancellation_reason: 'По просьбе клиента' };
    vi.mocked(adminIndividualServers.list).mockResolvedValueOnce({ requests: [eligible, locked], total: 2 })
      .mockResolvedValue({ requests: [cancelled, locked], total: 2 });
    vi.mocked(adminIndividualServers.cancel).mockResolvedValue(cancelled);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}><MemoryRouter><IndividualServerRequests /></MemoryRouter></QueryClientProvider>,
    );
    const action = await screen.findByRole('button', { name: 'Отменить предложение' });
    expect(screen.getAllByRole('button', { name: 'Отменить предложение' })).toHaveLength(1);
    fireEvent.click(action);
    expect(adminIndividualServers.cancel).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Причина отмены (необязательно)'), { target: { value: ' По просьбе клиента ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить отмену' }));
    expect(await screen.findByText('Отменено')).toBeTruthy();
    const reason = screen.getByText('По просьбе клиента');
    const disclosure = reason.closest('details');
    expect(disclosure?.open).toBe(false);
    fireEvent.click(screen.getByText('Подробнее'));
    expect(disclosure?.open).toBe(true);
    expect(adminIndividualServers.cancel).toHaveBeenCalledExactlyOnceWith(21, 'По просьбе клиента');
  });

});
