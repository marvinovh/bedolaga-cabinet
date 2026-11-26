import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';
import { MotionConfig } from 'framer-motion';
import {
  BackIcon,
  CloseIcon,
  CogIcon,
  InfoIcon,
  MoonIcon,
  ShuffleIcon,
  UserIcon,
} from '@/components/icons';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/primitives/Sheet';
import { Dialog, DialogContent } from '@/components/primitives/Dialog';
import { Switch } from '@/components/primitives/Switch';
import { copyToClipboard } from '@/utils/clipboard';
import {
  RvBarsIcon,
  RvCardIcon,
  RvChatIcon,
  RvCheckIcon,
  RvCopyIcon,
  RvGiftIcon,
  RvGlobeIcon,
  RvMonitorIcon,
  RvPhoneIcon,
  RvRefreshIcon,
  RvShieldIcon,
} from '@/components/rv/icons';
import {
  deviceLimit,
  formatDate,
  initialDevices,
  initialPayments,
  plans,
  resolveServer,
  useDemoPreference,
  useDemoTunnel,
  type MembershipState,
  type Plan,
} from './demo';
import { Empty, Home, Locations, PanelHeading, RowButton, RowContent, Subscription } from './views';
import brand from './brand.png';

const tabs = [
  { to: '/', label: 'VPN', Icon: RvShieldIcon },
  { to: '/locations', label: 'Локации', Icon: RvGlobeIcon },
  { to: '/subscription', label: 'Подписка', Icon: RvCardIcon },
  { to: '/profile', label: 'Профиль', Icon: UserIcon },
] as const;

const dialogs = {
  demo: ['Демо-режим', 'Подключение, аккаунт и платежи здесь смоделированы.'],
  access: [
    'Первое подключение',
    'На телефоне система запросит разрешение на добавление VPN-конфигурации. Продолжите, чтобы увидеть демо-сеанс.',
  ],
  plans: ['Выберите период', 'Демонстрационные тарифы. Списания не будет.'],
  devices: ['Устройства', 'Управление устройствами демонстрационного аккаунта.'],
  remove: ['Отвязать устройство?', 'Слот освободится в демонстрационном аккаунте.'],
  payments: ['История платежей', 'Операции демонстрационного аккаунта.'],
  referrals: ['Пригласить друга', 'Так выглядит код приглашения в демонстрационном аккаунте.'],
  support: ['Поддержка', 'Ответы на частые вопросы о приложении.'],
  theme: ['Внешний вид', 'Выберите тему приложения.'],
  routing: ['Маршрутизация', 'Выбор маршрута сохраняется для демонстрации в этом браузере.'],
  split: [
    'Раздельный туннель',
    'Выбор приложений для туннеля требует поддержки в системе и VPN-ядре. В веб-демо настройка недоступна.',
  ],
  diagnostics: ['Диагностика', 'Проверка доступности выбранного демо-сервера.'],
} as const;

type Popup = keyof typeof dialogs;
type Theme = 'dark' | 'light' | 'system';

const themes = { dark: 'Тёмная', light: 'Светлая', system: 'Как в системе' } as const;
const routes = { all: 'Весь трафик', smart: 'По правилам' } as const;

function useAppearance(theme: Theme) {
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      const root = document.documentElement;
      root.classList.toggle('dark', dark);
      root.classList.toggle('light', !dark);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#111111' : '#f2f0e8');
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [theme]);
}

function Choice({
  selected,
  title,
  detail,
  onClick,
}: {
  selected: boolean;
  title: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="mv-choice" aria-pressed={selected} onClick={onClick}>
      <span className="mv-row-text">
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <span className="mv-choice-mark" aria-hidden="true">
        {selected && <RvCheckIcon />}
      </span>
    </button>
  );
}

function Action({
  children,
  onClick,
  secondary = false,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn ${secondary ? 'btn-secondary' : 'btn-primary'} mv-primary`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

export interface VpnShellProps {
  children: ReactNode;
  onDemo: () => void;
}

export function MobileApp({ renderShell }: { renderShell?: (props: VpnShellProps) => ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const lastRoute = useRef(pathname);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [displayedPopup, setDisplayedPopup] = useState<Popup>('demo');
  const [notice, setNotice] = useState('');
  const [permission, setPermission] = useDemoPreference('vpn-permission', false);
  const [theme, setTheme] = useDemoPreference<Theme>('appearance', 'dark');
  const [auto, setAuto] = useDemoPreference('auto-reconnect', true);
  const [killSwitch, setKillSwitch] = useDemoPreference('kill-switch', false);
  const [routing, setRouting] = useDemoPreference<keyof typeof routes>('routing', 'all');
  const [selection, setSelection] = useDemoPreference('server', 'auto');
  const [favorites, setFavorites] = useDemoPreference<string[]>('favorites', []);
  const [devices, setDevices] = useDemoPreference('devices', initialDevices);
  const [payments, setPayments] = useDemoPreference('payments', initialPayments);
  const [access, setAccess] = useDemoPreference<{ state: MembershipState; until: number }>(
    'membership',
    {
      state: 'active',
      until: Date.now() + 21 * 86_400_000,
    },
  );
  const [plan, setPlan] = useState<Plan>(plans[0]);
  const [deviceToRemove, setDeviceToRemove] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState('');
  const [checkout, setCheckout] = useState<Plan | null>(null);
  const server = resolveServer(selection);
  const membership =
    access.state === 'active' && access.until <= Date.now() ? 'expired' : access.state;
  const tunnel = useDemoTunnel(auto, permission && membership === 'active');
  useAppearance(theme);

  useEffect(() => {
    if (lastRoute.current === pathname) return;
    lastRoute.current = pathname;
    setPopup(null);
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!checking) return;
    const timer = setTimeout(() => {
      setResult(
        tunnel.online
          ? `${server.city} · ${server.latency} мс по данным демо.`
          : 'Устройство без сети. Проверьте интернет и повторите тест.',
      );
      setChecking(false);
    }, 900);
    return () => clearTimeout(timer);
  }, [checking, server, tunnel.online]);

  useEffect(() => {
    if (!checkout) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      const until = new Date(Math.max(now, access.until));
      const day = until.getDate();
      until.setDate(1);
      until.setMonth(until.getMonth() + checkout.months);
      const lastDay = new Date(until.getFullYear(), until.getMonth() + 1, 0).getDate();
      until.setDate(Math.min(day, lastDay));
      setAccess({ state: 'active', until: until.getTime() });
      setPayments((previous) => [
        { id: String(now), date: now, price: checkout.price },
        ...previous,
      ]);
      setCheckout(null);
      setPopup(null);
      setNotice('Демо-подписка активна');
    }, 900);
    return () => clearTimeout(timer);
  }, [access.until, checkout, setAccess, setPayments]);

  function show(name: Popup) {
    if (!popup)
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDisplayedPopup(name);
    setPopup(name);
  }

  function toggle() {
    if (membership !== 'active') {
      navigate('/subscription');
    } else if (
      tunnel.phase === 'connected' ||
      tunnel.phase === 'connecting' ||
      tunnel.phase === 'reconnecting'
    ) {
      tunnel.disconnect();
    } else if (!permission) {
      show('access');
    } else {
      tunnel.connect();
    }
  }

  function pick(id: string) {
    setSelection(id);
    if (id !== selection && membership === 'active') {
      if (tunnel.phase === 'connected' || tunnel.phase === 'reconnecting') tunnel.reconnect();
      if (tunnel.phase === 'connecting') tunnel.connect();
    }
    navigate('/');
    setNotice(id === 'auto' ? 'Включён автовыбор' : `Выбран сервер: ${resolveServer(id).city}`);
  }

  function demoScenario(action: 'failure' | 'loss' | 'none' | 'expired' | 'reset') {
    const state = action === 'none' || action === 'expired' ? action : 'active';
    setAccess({ state, until: state === 'active' ? Date.now() + 21 * 86_400_000 : 0 });
    if (action === 'failure') {
      setPermission(true);
      tunnel.connect(true);
    } else if (action === 'loss') {
      setPermission(true);
      tunnel.reconnect();
    } else tunnel.disconnect();
    if (action === 'reset') {
      setPermission(false);
      setDevices(initialDevices);
      setPayments(initialPayments);
      setFavorites([]);
      setSelection('auto');
      setAuto(true);
      setKillSwitch(false);
      setRouting('all');
      setTheme('dark');
    }
    setPopup(null);
    navigate('/');
  }

  async function copyCode() {
    try {
      await copyToClipboard('RICH-DEMO');
      setNotice('Код скопирован');
    } catch {
      setNotice('Скопируйте код вручную: RICH-DEMO');
    }
  }

  const options: Record<Popup, ReactNode> = {
    demo: (
      <div className="mv-group">
        <RowButton
          icon={<RvRefreshIcon />}
          title="Потеря связи и восстановление"
          onClick={() => demoScenario('loss')}
        />
        <RowButton
          icon={<InfoIcon />}
          title="Ошибка подключения"
          onClick={() => demoScenario('failure')}
        />
        <RowButton
          icon={<RvCardIcon />}
          title="Подписка истекла"
          onClick={() => demoScenario('expired')}
        />
        <RowButton
          icon={<RvCardIcon />}
          title="Нет подписки"
          onClick={() => demoScenario('none')}
        />
        <RowButton
          icon={<RvRefreshIcon />}
          title="Сбросить демо-данные"
          onClick={() => demoScenario('reset')}
        />
      </div>
    ),
    access: (
      <Action
        onClick={() => {
          setPermission(true);
          setPopup(null);
          tunnel.connect();
        }}
      >
        Продолжить в демо
      </Action>
    ),
    plans: (
      <>
        <div className="mv-group" role="group" aria-label="Период подписки">
          {plans.map((item) => (
            <Choice
              key={item.id}
              title={item.label}
              detail={`${item.price.toLocaleString('ru-RU')} ₽`}
              selected={item.id === plan.id}
              onClick={() => {
                if (!checkout) setPlan(item);
              }}
            />
          ))}
        </div>
        <Action disabled={!!checkout} onClick={() => setCheckout(plan)}>
          {checkout ? 'Обработка…' : 'Подтвердить демо-оплату'}
        </Action>
        {checkout && (
          <p role="status" className="mv-dialog-note">
            Проверяем демонстрационный платёж.
          </p>
        )}
      </>
    ),
    devices: (
      <>
        <div className="mv-group">
          {devices.map((device) =>
            device.id === 'current' ? (
              <div className="mv-row" key={device.id}>
                <RowContent icon={<RvPhoneIcon />} title={device.name} detail={device.detail} />
              </div>
            ) : (
              <RowButton
                key={device.id}
                icon={<RvMonitorIcon />}
                title={device.name}
                detail="Отвязать устройство"
                onClick={() => {
                  setDeviceToRemove(device.id);
                  show('remove');
                }}
              />
            ),
          )}
        </div>
        <p className="mv-dialog-note" role="status">
          {notice}
        </p>
      </>
    ),
    remove: (
      <>
        <Action
          onClick={() => {
            setDevices((items) => items.filter((device) => device.id !== deviceToRemove));
            show('devices');
            setNotice('Устройство отвязано');
          }}
        >
          Отвязать
        </Action>
        <Action secondary onClick={() => show('devices')}>
          Отмена
        </Action>
      </>
    ),
    payments: payments.length ? (
      <ul className="mv-group">
        {payments.map((payment) => (
          <li key={payment.id} className="mv-row">
            <RowContent
              icon={<RvCardIcon />}
              title={`${payment.price.toLocaleString('ru-RU')} ₽`}
              detail={formatDate(payment.date)}
            />
            <span className="mv-latency">Демо</span>
          </li>
        ))}
      </ul>
    ) : (
      <Empty icon={<RvCardIcon />} title="Платежей пока нет">
        Операции появятся после оформления подписки.
      </Empty>
    ),
    referrals: (
      <>
        <div className="mv-group">
          <RowButton
            icon={<RvCopyIcon />}
            title="RICH-DEMO"
            detail="Скопировать код"
            onClick={() => void copyCode()}
          />
        </div>
        <p role="status" className="mv-dialog-note">
          {notice}
        </p>
      </>
    ),
    support: (
      <div className="mv-group mv-faq">
        <details>
          <summary>Почему VPN не подключается?</summary>
          <p>Проверьте сеть и выберите доступный сервер. Проверку можно запустить в настройках.</p>
        </details>
        <details>
          <summary>Как сменить сервер?</summary>
          <p>Откройте «Локации» и выберите нужный сервер. Активный сеанс переподключится.</p>
        </details>
        <details>
          <summary>Как управлять подпиской?</summary>
          <p>Откройте вкладку «Подписка», чтобы посмотреть тариф, лимиты и варианты продления.</p>
        </details>
        <a className="mv-row" href="/support" target="_blank" rel="noreferrer">
          <RowContent icon={<RvChatIcon />} title="Открыть поддержку RICH VPN" />
        </a>
      </div>
    ),
    theme: (
      <div className="mv-group" role="group" aria-label="Тема приложения">
        {(Object.entries(themes) as [Theme, string][]).map(([id, title]) => (
          <Choice key={id} selected={theme === id} title={title} onClick={() => setTheme(id)} />
        ))}
      </div>
    ),
    routing: (
      <div className="mv-group" role="group" aria-label="Режим маршрутизации">
        <Choice
          selected={routing === 'all'}
          title={routes.all}
          detail="Направлять все соединения через VPN"
          onClick={() => setRouting('all')}
        />
        <Choice
          selected={routing === 'smart'}
          title={routes.smart}
          detail="Направлять через VPN трафик по правилам ядра"
          onClick={() => setRouting('smart')}
        />
      </div>
    ),
    split: null,
    diagnostics: (
      <>
        <div className="mv-group">
          <div className="mv-row">
            <RowContent
              icon={<RvBarsIcon />}
              title={server.city}
              detail={`${server.id.toUpperCase()} · ${tunnel.online ? 'Сеть доступна' : 'Без сети'}`}
            />
          </div>
        </div>
        <Action
          disabled={checking}
          onClick={() => {
            setResult('');
            setChecking(true);
          }}
        >
          {checking ? 'Проверяем…' : 'Запустить проверку'}
        </Action>
        <p className="mv-dialog-note" role="status">
          {checking ? 'Проверяем подключение.' : result}
        </p>
      </>
    ),
  };

  const screens = (
    <main className="mv-main" tabIndex={-1} ref={main}>
      <Routes>
        <Route
          index
          element={
            <Home
              phase={tunnel.phase}
              since={tunnel.since}
              online={tunnel.online}
              membership={membership}
              until={access.until}
              selection={selection}
              onToggle={toggle}
              killSwitch={killSwitch}
              quickSettings={
                renderShell && (
                  <section
                    className="mv-home-section dv-session-options"
                    aria-label="Параметры VPN"
                  >
                    <h2 className="mv-label">Параметры VPN</h2>
                    <div className="mv-group">
                      <RowButton
                        icon={<RvBarsIcon />}
                        title="Диагностика"
                        detail={tunnel.online ? 'Сеть доступна' : 'Без сети'}
                        onClick={() => show('diagnostics')}
                      />
                      <RowButton
                        icon={<CogIcon />}
                        title="Автоподключение"
                        detail={auto ? 'Включено' : 'Выключено'}
                        onClick={() => navigate('/profile/settings')}
                      />
                    </div>
                  </section>
                )
              }
            />
          }
        />
        <Route
          path="locations"
          element={
            <Locations
              selection={selection}
              favorites={favorites}
              onPick={pick}
              onFavorite={(id) =>
                setFavorites((items) =>
                  items.includes(id) ? items.filter((item) => item !== id) : [...items, id],
                )
              }
            />
          }
        />
        <Route
          path="subscription"
          element={
            <Subscription
              membership={membership}
              until={access.until}
              deviceCount={devices.length}
              onPlans={() => show('plans')}
            />
          }
        />
        <Route
          path="profile"
          element={
            <>
              <PanelHeading title="Профиль" />
              <div className="mv-account">
                <div className="mv-account-avatar" aria-hidden="true">
                  R
                </div>
                <div>
                  <strong>Демо-аккаунт</strong>
                  <small>ID 002184</small>
                </div>
              </div>
              <div className="mv-group">
                <RowButton
                  icon={<RvMonitorIcon />}
                  title="Устройства"
                  detail={`${devices.length} из ${deviceLimit}`}
                  onClick={() => show('devices')}
                />
                <RowButton
                  icon={<RvCardIcon />}
                  title="История платежей"
                  onClick={() => show('payments')}
                />
                <RowButton
                  icon={<RvGiftIcon />}
                  title="Реферальная программа"
                  onClick={() => show('referrals')}
                />
              </div>
              <div className="mv-group mv-spaced">
                <RowButton
                  icon={<CogIcon />}
                  title="Настройки"
                  onClick={() => navigate('/profile/settings')}
                />
                <RowButton
                  icon={<RvChatIcon />}
                  title="Поддержка"
                  onClick={() => show('support')}
                />
              </div>
            </>
          }
        />
        <Route
          path="profile/settings"
          element={
            <>
              <PanelHeading title="Настройки">
                <Link className="mv-icon-button" to="/profile" aria-label="Назад в профиль">
                  <BackIcon />
                </Link>
              </PanelHeading>
              <h2 className="mv-label mv-block-title">Соединение</h2>
              <div className="mv-group">
                <div className="mv-switch-row">
                  <Switch
                    label="Автоподключение"
                    description="Подключаться при запуске и после обрыва"
                    checked={auto}
                    onChange={setAuto}
                  />
                </div>
                <div className="mv-switch-row">
                  <Switch
                    label="Kill Switch"
                    description="Блокировка трафика при обрыве · демо"
                    checked={killSwitch}
                    onChange={setKillSwitch}
                  />
                </div>
                <RowButton
                  icon={<RvGlobeIcon />}
                  title="Маршрутизация"
                  detail={routes[routing]}
                  onClick={() => show('routing')}
                />
                <RowButton
                  icon={<ShuffleIcon />}
                  title="Раздельный туннель"
                  detail="Требуется поддержка платформы"
                  onClick={() => show('split')}
                />
              </div>
              <h2 className="mv-label mv-block-title">Приложение</h2>
              <div className="mv-group">
                <RowButton
                  icon={<MoonIcon />}
                  title="Внешний вид"
                  detail={themes[theme]}
                  onClick={() => show('theme')}
                />
                <RowButton
                  icon={<RvBarsIcon />}
                  title="Диагностика"
                  onClick={() => show('diagnostics')}
                />
              </div>
            </>
          }
        />
        <Route
          path="*"
          element={
            <>
              <PanelHeading title="Страница не найдена" />
              <Link className="btn btn-primary mv-primary" to="/">
                На главный экран
              </Link>
            </>
          }
        />
      </Routes>
    </main>
  );

  const Modal = renderShell ? Dialog : Sheet;
  const ModalContent = renderShell ? DialogContent : SheetContent;

  return (
    <MotionConfig reducedMotion="user">
      {renderShell ? (
        renderShell({ children: screens, onDemo: () => show('demo') })
      ) : (
        <div className="mv-app">
          <header className="mv-header">
            <div className="mv-header-inner">
              <Link to="/" className="mv-brand" aria-label="RICH VPN, главный экран">
                <img src={brand} alt="" width="34" height="34" />
                <span>richvpn</span>
              </Link>
              <button className="mv-demo-button" type="button" onClick={() => show('demo')}>
                <span />
                Демо-режим
              </button>
            </div>
          </header>
          {screens}
          <nav className="mv-nav" aria-label="Основная навигация">
            <div className="mv-nav-inner">
              {tabs.map(({ to, label, Icon }) => (
                <NavLink key={to} to={to} end={to !== '/profile'}>
                  <span className="mv-tab-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        </div>
      )}
      <Modal
        open={popup !== null}
        onOpenChange={(open) => {
          if (!open && !checkout) setPopup(null);
        }}
      >
        <ModalContent
          className={renderShell ? 'mv-sheet dv-dialog' : 'mv-sheet'}
          {...(renderShell ? { showCloseButton: false } : { enableDragToClose: !checkout })}
          onEscapeKeyDown={(event) => {
            if (checkout) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (checkout) event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (returnFocus.current?.isConnected ? returnFocus.current : main.current)?.focus({
              preventScroll: true,
            });
          }}
        >
          <div className="mv-sheet-body">
            <div className="mv-sheet-header">
              <SheetTitle>{dialogs[displayedPopup][0]}</SheetTitle>
              <SheetClose asChild>
                <button
                  type="button"
                  className="mv-icon-button"
                  aria-label="Закрыть"
                  disabled={!!checkout}
                >
                  <CloseIcon />
                </button>
              </SheetClose>
            </div>
            <SheetDescription className="mv-sheet-description">
              {renderShell && displayedPopup === 'access'
                ? 'При первом подключении настольный клиент предложит настроить VPN в системе. Продолжите, чтобы увидеть демо-сеанс.'
                : dialogs[displayedPopup][1]}
            </SheetDescription>
            <div className="mv-sheet-actions">{options[displayedPopup]}</div>
          </div>
        </ModalContent>
      </Modal>
      <div className="mv-toast-slot" role="status">
        {notice && !popup && <div className="mv-toast">{notice}</div>}
      </div>
    </MotionConfig>
  );
}
