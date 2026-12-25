// @vitest-environment jsdom
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { statsApi } from '@/api/admin';
import { MassPushHistory } from './MassPushHistory';

vi.mock('@/api/admin', () => ({ statsApi: { getRichAppPushHistory: vi.fn() } }));
vi.mock('@/utils/uiLocale', () => ({ uiLocale: () => 'ru-RU' }));
vi.stubGlobal('React', React);
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function openHistory() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MassPushHistory />
    </QueryClientProvider>,
  );
}

it('shows admin, timestamp and accepted devices, then loads the next mass-only page', async () => {
  vi.mocked(statsApi.getRichAppPushHistory)
    .mockResolvedValueOnce({ total: 21, items: [{
      id: 1, title: 'Пробный пуш', body: 'Текст уведомления', admin_id: 17,
      admin_name: 'Тестовый админ', created_at: '2026-12-09T12:15:00Z',
      sent: 9, total: 12, failed: 3, target_user_id: null, recipient_user_ids: [],
    }] })
    .mockResolvedValueOnce({ total: 21, items: [] });
  openHistory();
  expect(await screen.findByText('Пробный пуш')).toBeTruthy();
  expect(screen.getByText('Принято: 9 из 12 · Ошибок: 3')).toBeTruthy();
  expect(screen.getByText(/Тестовый админ/)).toBeTruthy();
  expect(screen.getByText('Тестовый админ', { exact: false }).querySelector('time')?.dateTime)
    .toBe('2026-12-09T12:15:00Z');
  expect(screen.getByText('Текст уведомления')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Далее' }));
  expect(await screen.findByText('2 / 2')).toBeTruthy();
  expect(statsApi.getRichAppPushHistory).toHaveBeenNthCalledWith(1, 0, undefined, 'mass');
  expect(statsApi.getRichAppPushHistory).toHaveBeenNthCalledWith(2, 20, undefined, 'mass');
});

it('offers a retry and shows a meaningful empty state', async () => {
  vi.mocked(statsApi.getRichAppPushHistory)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ total: 0, items: [] });
  openHistory();
  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
  expect(await screen.findByText('Массовых рассылок пока нет.')).toBeTruthy();
});
