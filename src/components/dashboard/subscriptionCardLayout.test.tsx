// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlatformProvider } from '@/platform/PlatformProvider';
import type { Subscription, SubscriptionListItem } from '@/types';

/**
 * Вёрстка карточки подписки на телефоне.
 *
 * У тарифа с длинным именем («🟡 Компания - 10 устройств») плитка «Осталось»
 * уезжала за правый край карточки: у флекс-элемента без `min-w-0` минимальная
 * ширина равна ширине неразрывного текста внутри. А десять точек-индикаторов
 * съедали 124px из 272px плитки «Подключить устройство», и заголовок ломался
 * на четыре строки.
 *
 * jsdom не считает раскладку, поэтому здесь сторожатся сами признаки:
 * ограничитель ширины у обеих плиток и вид индикатора устройств.
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'ru', changeLanguage: () => Promise.resolve() },
  }),
  Trans: ({ children }: { children?: unknown }) => children ?? null,
  initReactI18next: { type: '3rdParty', init: () => {} },
}));

const subscription = (overrides: Partial<Subscription> = {}): Subscription => ({
  id: 42,
  status: 'active',
  is_trial: false,
  start_date: '2026-08-07T00:00:00Z',
  end_date: '2029-08-29T00:00:00Z',
  days_left: 1085,
  hours_left: 0,
  minutes_left: 0,
  time_left_display: '',
  traffic_limit_gb: 250,
  traffic_used_gb: 22.2,
  traffic_used_percent: 9,
  device_limit: 10,
  connected_squads: [],
  servers: [],
  autopay_enabled: false,
  autopay_days_before: 3,
  subscription_url: 'https://example.com/sub/abc',
  hide_subscription_link: false,
  is_active: true,
  is_expired: false,
  is_limited: false,
  tariff_id: 7,
  tariff_name: '🟡 Компания - 10 устройств',
  ...overrides,
});

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

afterEach(cleanup);

const idleMutation = {
  mutate: () => {},
  isPending: false,
} as unknown as Parameters<
  typeof import('./SubscriptionCardActive').default
>[0]['refreshTrafficMutation'];

async function renderCard(sub: Subscription, connectedDevices = 0) {
  const Card = (await import('./SubscriptionCardActive')).default;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}>
      <PlatformProvider>
        <MemoryRouter initialEntries={['/']}>
          <Card
            subscription={sub}
            trafficData={null}
            refreshTrafficMutation={idleMutation}
            trafficRefreshCooldown={0}
            connectedDevices={connectedDevices}
          />
        </MemoryRouter>
      </PlatformProvider>
    </QueryClientProvider>,
  );
  return container;
}

describe('герой подписки', () => {
  it('имя тарифа переносится, а не обрезается в одну строку', async () => {
    await renderCard(subscription());

    const name = screen.getByText('🟡 Компания - 10 устройств');
    expect(name.className).toContain('line-clamp-2');
    expect(name.className).toContain('min-w-0');
    expect(name.className).not.toContain('truncate');
  });
});

describe('индикатор устройств', () => {
  const slots = (container: Element) => container.querySelectorAll('.rv-slots > i');

  it('слоты по числу устройств, занятые отмечены', async () => {
    const container = await renderCard(subscription({ device_limit: 5 }), 2);

    expect(slots(container)).toHaveLength(5);
    expect(container.querySelectorAll('.rv-slots > i.on')).toHaveLength(2);
  });

  it('при большом лимите — полоса вместо слотов', async () => {
    const container = await renderCard(subscription({ device_limit: 20 }), 10);

    expect(slots(container)).toHaveLength(0);
    expect(container.querySelector('.rv-meter > i')).toBeTruthy();
  });
});

describe('герой нескольких подписок', () => {
  it.each([
    { status: 'disabled', label: 'Стандартный' },
    { status: 'active', label: 'Стандартный • Премиум' },
  ])('показывает активные тарифы, когда второй тариф $status', async ({ status, label }) => {
    const { MultiSubscriptions } = await import('./MultiSubscriptions');
    const standard: SubscriptionListItem = {
      ...subscription(),
      tariff_id: 7,
      tariff_name: 'Стандартный',
      end_date: null,
      subscription_crypto_link: null,
    };
    const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <MultiSubscriptions
            subscriptions={[
              { ...standard, id: 1, status: 'disabled', tariff_name: 'Базовый' },
              standard,
              { ...standard, id: 2, status, tariff_name: 'Премиум' },
            ]}
            tariffs={undefined}
            canBuyMore={false}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const hero = screen.getByRole('heading', { name: 'rv.vpn rv.works' }).parentElement;
    expect(hero?.firstElementChild?.textContent).toBe(label);
  });
});
