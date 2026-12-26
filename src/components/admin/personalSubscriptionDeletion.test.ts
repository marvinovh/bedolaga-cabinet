import { afterEach, expect, it, vi } from 'vitest';
import { canDeletePersonalAdminSubscription, deletePersonalAdminSubscription } from './personalSubscriptionDeletion';
const { remove } = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock('@/api/adminUsers', () => ({ adminUsersApi: { deleteSubscription: remove } }));
afterEach(() => vi.resetAllMocks());

const granted = { id: 501, individual_server_request_id: 109, can_delete_subscription: true, is_active: true, is_trial: false };

it('calls the standard DELETE with exact owner and selected active paid subscription IDs', async () => {
  remove.mockResolvedValue({ status: 'deleted' });
  await expect(deletePersonalAdminSubscription(88, granted)).resolves.toBe('deleted');
  expect(remove).toHaveBeenCalledExactlyOnceWith(88, 501, true);
});

it('permits a scoped already cancelled subscription without force', async () => {
  remove.mockResolvedValue({ status: 'deleted' });
  await expect(deletePersonalAdminSubscription(88, { ...granted, is_active: false })).resolves.toBe('deleted');
  expect(remove).toHaveBeenCalledExactlyOnceWith(88, 501, false);
});

it('never sends a delete without the explicit server flag and well-formed scope', async () => {
  expect(canDeletePersonalAdminSubscription({ ...granted, can_delete_subscription: undefined })).toBe(false);
  await expect(deletePersonalAdminSubscription(88, { ...granted, individual_server_request_id: null })).resolves.toBe('unverified');
  await expect(deletePersonalAdminSubscription(88, { ...granted, id: NaN })).resolves.toBe('unverified');
  expect(remove).not.toHaveBeenCalled();
});

it('keeps pending separate from success and requires the expected success shape', async () => {
  remove.mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { detail: { code: 'personal_subscription_delete_pending' } } } });
  await expect(deletePersonalAdminSubscription(88, granted)).resolves.toBe('pending');
  remove.mockResolvedValueOnce({ status: 'other' });
  await expect(deletePersonalAdminSubscription(88, granted)).resolves.toBe('unverified');
  remove.mockRejectedValueOnce(new Error('offline'));
  await expect(deletePersonalAdminSubscription(88, granted)).rejects.toThrow('offline');
});
