// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { DevicesPanel } from './DevicesPanel';
import type { Subscription } from '@/types';

const api = vi.hoisted(() => ({ getDevices: vi.fn(), setDeviceApproval: vi.fn(), decideDeviceApproval: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));
vi.mock('@/platform', () => ({
  useHaptic: () => ({ notification: () => {} }),
  usePlatform: () => ({ haptic: { impact: () => {} } }),
}));
vi.mock('@/platform/hooks/useNativeDialog', () => ({
  useDestructiveConfirm: () => async () => true,
}));
vi.mock('@/api/subscription', () => ({ subscriptionApi: api }));

const base = { total: 0, device_limit: 2, devices: [] };
const request = (id: string, name: string) => ({
  id, display_name: name, platform: 'Android',
  created_at: '2026-12-19T10:00:00Z', expires_at: '2026-12-20T10:00:00Z',
});
function mount(initial: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const panel = (id: number) => (
    <QueryClientProvider client={client}>
      <DevicesPanel subscription={{ id } as Subscription} subscriptionId={id} />
    </QueryClientProvider>
  );
  const view = render(panel(initial));
  return { client, select: (id: number) => view.rerender(panel(id)) };
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('does not expose approval or pending requests without a positive backend capability flag', async () => {
  api.getDevices.mockResolvedValue({ ...base, approval_available: false, approval_enabled: false, pending_device_requests: [request('q', 'Should not render')] });
  mount(11);
  await screen.findByText('subscription.noDevices');
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByText('Should not render')).toBeNull();
});

it('switches on explicitly scoped device approval and refetches only that subscription', async () => {
  let enabled = false;
  api.getDevices.mockImplementation(async (id: number) => ({
    ...base, approval_available: true, approval_enabled: id === 11 && enabled,
  }));
  api.setDeviceApproval.mockImplementation(async () => { enabled = true; });
  const { client } = mount(11);
  client.setQueryData(['devices', 22], { ...base, approval_available: true, approval_enabled: false });
  const otherState = client.getQueryState(['devices', 22]);
  const toggle = await screen.findByRole('switch');
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));
  expect(api.setDeviceApproval.mock.calls).toEqual([[11, true]]);
  expect(client.getQueryState(['devices', 22])).toEqual(otherState);
});

it('offers both actions after switching subscriptions; always sends the selected subscription and exact request', async () => {
  const pending = new Map<number, Array<ReturnType<typeof request>>>([
    [11, [request('r11', 'First phone')]], [22, [request('r22', 'Second phone')]],
  ]);
  api.getDevices.mockImplementation(async (id: number) => ({
    ...base, approval_available: true, approval_enabled: true, pending_device_requests: pending.get(id),
  }));
  api.decideDeviceApproval.mockImplementation(async (id: number) => { pending.set(id, []); });
  const { select } = mount(11);
  await screen.findByText('First phone');
  select(22);
  await screen.findByText('Second phone');
  expect(screen.queryByText('First phone')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'subscription.deviceApprovalRejectNamed' }));
  await screen.findByText('subscription.deviceApprovalEmpty');
  select(11);
  await screen.findByText('First phone');
  fireEvent.click(screen.getByRole('button', { name: 'subscription.deviceApprovalAcceptNamed' }));
  await screen.findByText('subscription.deviceApprovalEmpty');
  expect(api.decideDeviceApproval.mock.calls).toEqual([[22, 'r22', 'reject'], [11, 'r11', 'approve']]);
});



it('keeps already-enabled approval manageable while fresh enablement is unavailable', async () => {
  let enabled = true;
  let pending = [request('approve-q', 'Allow this phone'), request('reject-q', 'Reject this phone')];
  api.getDevices.mockImplementation(async () => ({
    ...base, approval_available: false, approval_enabled: enabled, pending_device_requests: pending,
  }));
  api.decideDeviceApproval.mockImplementation(async (_scope: number, id: string) => {
    pending = pending.filter((entry) => entry.id !== id);
  });
  api.setDeviceApproval.mockImplementation(async (_scope: number, next: boolean) => { enabled = next; });
  mount(11);

  expect((await screen.findByRole('switch')).getAttribute('aria-checked')).toBe('true');
  fireEvent.click(screen.getAllByRole('button', { name: 'subscription.deviceApprovalAcceptNamed' })[0]);
  await waitFor(() => expect(screen.queryByText('Allow this phone')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'subscription.deviceApprovalRejectNamed' }));
  await screen.findByText('subscription.deviceApprovalEmpty');
  expect(api.decideDeviceApproval.mock.calls).toEqual([[11, 'approve-q', 'approve'], [11, 'reject-q', 'reject']]);

  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() => expect(screen.queryByRole('switch')).toBeNull());
  expect(api.setDeviceApproval.mock.calls).toEqual([[11, false]]);
});
