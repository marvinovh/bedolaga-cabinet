// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@/config/constants';
import { usePermissionStore } from '@/store/permissions';
import { safeLocal } from '@/utils/safeStorage';
import { AdminSidebar } from './AdminSidebar';

vi.mock('@/components/rv', () => ({ Brand: () => null }));
vi.mock('@/store/auth', () => ({
  useAuthStore: (select: (state: { user: { id: number } }) => unknown) =>
    select({ user: { id: 42 } }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name: string }) => (options ? `${key}: ${options.name}` : key),
    i18n: { language: 'en' },
  }),
}));

const storageKey = `${STORAGE_KEYS.ADMIN_NAV_PINS}:42`;

function renderSidebar(path = '/admin/dashboard') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminSidebar drawerOpen={false} onClose={() => {}} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  usePermissionStore.getState().reset();
  safeLocal.removeItem(storageKey);
});

describe('admin sidebar', () => {
  it('exposes every permitted category and marks the most specific current route', () => {
    usePermissionStore.setState({ permissions: ['*:*'] });
    renderSidebar('/admin/roles/assign');

    expect(screen.getByRole('heading', { name: 'admin.groups.analytics' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'admin.nav.payments' })).toBeTruthy();
    const navigation = screen.getByRole('navigation');
    expect(within(navigation).getAllByRole('link', { current: 'page' })).toHaveLength(1);
    expect(within(navigation).getByRole('link', { current: 'page' }).getAttribute('href')).toBe(
      '/admin/roles/assign',
    );
    expect(navigation.querySelector('[aria-expanded]')).toBeNull();
  });

  it('moves a pinned link to the top and restores its category when unpinned', () => {
    usePermissionStore.setState({ permissions: ['*:*'] });
    const { unmount } = renderSidebar();
    fireEvent.click(screen.getByRole('button', { name: 'admin.sidebar.pin: admin.nav.payments' }));

    const pinnedRegion = screen.getByRole('region', { name: 'admin.sidebar.pinned' });
    expect(screen.getByRole('link', { name: 'admin.nav.payments' })).toBe(
      within(pinnedRegion).getByRole('link', { name: 'admin.nav.payments' }),
    );
    expect(screen.getByRole('link', { current: 'page' }).getAttribute('href')).toBe(
      '/admin/dashboard',
    );
    unmount();
    renderSidebar();

    const pinned = within(screen.getByRole('region', { name: 'admin.sidebar.pinned' }));
    expect(pinned.getByRole('link', { name: 'admin.nav.payments' })).toBeTruthy();
    fireEvent.click(
      pinned.getByRole('button', { name: 'admin.sidebar.unpin: admin.nav.payments' }),
    );
    expect(screen.queryByRole('heading', { name: 'admin.sidebar.pinned' })).toBeNull();
    expect(screen.getByRole('link', { name: 'admin.nav.payments' })).toBeTruthy();
    expect(safeLocal.getJson(storageKey, null)).toEqual([]);
  });

  it('filters saved pins by permissions and deduplicates stored paths', () => {
    safeLocal.setJson(storageKey, [
      '/admin/payments',
      '/admin/dashboard',
      '/admin/dashboard',
      null,
    ]);
    usePermissionStore.setState({ permissions: ['stats:read'] });
    renderSidebar();

    expect(screen.queryByRole('link', { name: 'admin.nav.payments' })).toBeNull();
    expect(screen.getByRole('link', { name: 'admin.nav.dashboard' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'admin.groups.analytics' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'dashboard' } });
    expect(screen.queryByText('admin.sidebar.noResults')).toBeNull();
  });
});
