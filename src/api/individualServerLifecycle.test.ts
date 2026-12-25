import { expect, it, vi } from 'vitest';
import { individualServerApi } from './individualServer';

const calls = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('./client', () => ({ default: calls }));

it('adds explicit private scope to every lifecycle request, never passing a primary/default scope', async () => {
  calls.get.mockResolvedValue({ data: [] });
  calls.post.mockResolvedValue({ data: {} });
  calls.patch.mockResolvedValue({ data: {} });
  const expected = { params: { subscription_id: 88, individual_server: true } };
  const path = '/cabinet/subscription';
  const date = '2027-01-19T12:00:00Z';
  await individualServerApi.getRenewalOptions(88);
  await individualServerApi.renewSubscription(88, 'private-operation', date, 60);
  await individualServerApi.updateAutopay(88, true);
  expect(calls.get).toHaveBeenCalledExactlyOnceWith(path + '/renewal-options', expected);
  expect(calls.post).toHaveBeenCalledExactlyOnceWith(path + '/renew', {
    period_days: 60, operation_id: 'private-operation', expected_end_date: date,
  }, expected);
  expect(calls.patch).toHaveBeenCalledExactlyOnceWith(path + '/autopay', { enabled: true }, expected);
});
