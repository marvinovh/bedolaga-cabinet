import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRightIcon, CloseIcon, LockIcon, SearchIcon, StarIcon } from '@/components/icons';
import { RvBoltIcon, RvCardIcon, RvCheckIcon, RvGlobeIcon } from '@/components/rv/icons';
import { PiPower } from 'react-icons/pi';
import {
  deviceLimit,
  formatDate,
  resolveServer,
  servers,
  traffic,
  type MembershipState,
  type TunnelPhase,
} from './demo';

const headings = {
  idle: ['VPN выключен', ''],
  connecting: ['Подключение', 'Устанавливаем соединение.'],
  connected: ['VPN включён', 'Демонстрационное соединение активно.'],
  reconnecting: ['Переподключение', 'Восстанавливаем соединение.'],
  error: ['Ошибка подключения', 'Повторите попытку или выберите другой сервер.'],
  expired: ['Подписка истекла', 'Продлите подписку, чтобы подключиться.'],
  none: ['Нет подписки', 'Выберите тариф, чтобы подключиться.'],
} as const;

export function PanelHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mv-page-heading">
      {children}
      <h1>{title}</h1>
    </div>
  );
}

export function RowContent({
  icon,
  title,
  detail,
}: {
  icon: ReactNode;
  title: string;
  detail?: ReactNode;
}) {
  return (
    <>
      <span className="mv-row-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="mv-row-text">
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </>
  );
}

export function RowButton({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className="mv-row" onClick={onClick}>
      <RowContent icon={icon} title={title} detail={detail} />
      <ChevronRightIcon />
    </button>
  );
}

export function Empty({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mv-empty">
      <span className="mv-row-icon" aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}

function SessionClock({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <time aria-label="Длительность сеанса" className="mv-clock">
      {[Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((part) => String(part).padStart(2, '0'))
        .join(':')}
    </time>
  );
}

export function Home({
  phase,
  since,
  online,
  membership,
  until,
  selection,
  onToggle,
  killSwitch,
  quickSettings,
}: {
  phase: TunnelPhase;
  since: number;
  online: boolean;
  membership: MembershipState;
  until: number;
  selection: string;
  onToggle: () => void;
  killSwitch: boolean;
  quickSettings?: ReactNode;
}) {
  const state = membership === 'active' ? phase : membership;
  const [title, description] = headings[state];
  const server = resolveServer(selection);
  const busy = state === 'connecting' || state === 'reconnecting';
  const action = busy
    ? 'Отменить'
    : state === 'connected'
      ? 'Отключить'
      : state === 'error'
        ? 'Повторить'
        : state === 'expired'
          ? 'Продлить подписку'
          : state === 'none'
            ? 'Выбрать тариф'
            : 'Подключить';

  const control = (
    <>
      <span className="mv-power" aria-hidden="true">
        {state === 'none' || state === 'expired' ? <LockIcon /> : <PiPower />}
      </span>
      <span className="mv-power-label">{action}</span>
    </>
  );

  return (
    <div className="mv-home-layout">
      <section className="mv-hero" data-phase={state} aria-labelledby="vpn-state">
        <div className="mv-hero-status" role="status">
          <h1 id="vpn-state">{title}</h1>
          {description && (
            <p>
              {!online && state === 'reconnecting' ? 'Ожидаем восстановления сети.' : description}
            </p>
          )}
        </div>
        <div className="mv-vpn-stage">
          <div className="mv-dial" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          {membership === 'active' ? (
            <button className="mv-power-control" type="button" onClick={onToggle}>
              {control}
            </button>
          ) : (
            <Link className="mv-power-control" to="/subscription">
              {control}
            </Link>
          )}
        </div>
        <div className="mv-session-data">
          {state === 'connected' && <SessionClock since={since} />}
          {killSwitch && (state === 'reconnecting' || (state === 'error' && !online)) && (
            <span className="mv-session-label">Kill Switch · трафик заблокирован в демо</span>
          )}
        </div>
      </section>
      <div className="mv-home-details">
        <section className="mv-home-section" aria-label="Сервер подключения">
          <h2 className="mv-label">Локация</h2>
          <Link className="mv-row mv-card-row" to="/locations" aria-label="Сменить сервер">
            <RowContent
              icon={<span className="mv-flag">{server.flag}</span>}
              title={server.country}
              detail={selection === 'auto' ? `${server.city} · Автовыбор` : server.city}
            />
            <span className="mv-latency">{server.latency} мс</span>
            <ChevronRightIcon />
          </Link>
        </section>
        <section className="mv-home-section" aria-label="Текущая подписка">
          <h2 className="mv-label">Подписка</h2>
          <Link to="/subscription" className="mv-row mv-card-row">
            <RowContent
              icon={<RvCardIcon />}
              title={membership === 'none' ? 'Выбрать тариф' : 'RICH VPN'}
              detail={
                membership === 'active'
                  ? `До ${formatDate(until)}`
                  : membership === 'expired'
                    ? 'Срок действия истёк'
                    : 'Подписка не оформлена'
              }
            />
            <span
              className={`mv-sub-dot ${membership === 'active' ? 'is-active' : ''}`}
              aria-hidden="true"
            />
            <ChevronRightIcon />
          </Link>
        </section>
        {quickSettings}
      </div>
    </div>
  );
}

export function Locations({
  selection,
  favorites,
  onPick,
  onFavorite,
}: {
  selection: string;
  favorites: string[];
  onPick: (id: string) => void;
  onFavorite: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<'all' | 'favorites' | 'online'>('all');
  const query = search.trim().toLowerCase();
  const visible = servers.filter(
    (server) =>
      (filter !== 'favorites' || favorites.includes(server.id)) &&
      (filter !== 'online' || server.latency !== null) &&
      [server.country, server.city, server.id].some((value) => value.toLowerCase().includes(query)),
  );
  return (
    <>
      <PanelHeading title="Локации" />
      <div className="mv-search">
        <SearchIcon />
        <input
          ref={input}
          type="search"
          placeholder="Страна, город или сервер"
          aria-label="Поиск сервера"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {search && (
          <button
            className="mv-icon-button"
            type="button"
            aria-label="Очистить поиск"
            onClick={() => {
              setSearch('');
              input.current?.focus();
            }}
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <div className="mv-segments" role="group" aria-label="Фильтр серверов">
        {(
          [
            ['all', 'Все'],
            ['favorites', 'Избранные'],
            ['online', 'Доступные'],
          ] as const
        ).map(([id, title]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {title}
          </button>
        ))}
      </div>
      {!query && filter !== 'favorites' && (
        <button
          type="button"
          className="mv-row mv-auto"
          aria-pressed={selection === 'auto'}
          onClick={() => onPick('auto')}
        >
          <RowContent
            icon={<RvBoltIcon />}
            title="Автовыбор"
            detail="Доступный сервер с наименьшей задержкой"
          />
          {selection === 'auto' ? <RvCheckIcon /> : <ChevronRightIcon />}
        </button>
      )}
      <div className="mv-section-title">
        <h2 className="mv-label">Серверы</h2>
        <span>{visible.length}</span>
      </div>
      {visible.length > 0 ? (
        <ul className="mv-group mv-servers">
          {visible.map((server) => {
            const favorite = favorites.includes(server.id);
            return (
              <li key={server.id} className="mv-server" data-selected={selection === server.id}>
                <button
                  type="button"
                  className="mv-row mv-server-pick"
                  disabled={server.latency === null}
                  aria-pressed={selection === server.id}
                  onClick={() => onPick(server.id)}
                >
                  <RowContent
                    icon={<span className="mv-flag">{server.flag}</span>}
                    title={server.country}
                    detail={`${server.city} · ${server.id.toUpperCase()}`}
                  />
                  <span className="mv-latency" data-unavailable={server.latency === null}>
                    {server.latency === null ? 'Недоступен' : `${server.latency} мс`}
                  </span>
                  {selection === server.id && <RvCheckIcon />}
                </button>
                <button
                  type="button"
                  className="mv-icon-button mv-favorite"
                  aria-label={`В избранном: ${server.city}`}
                  aria-pressed={favorite}
                  onClick={() => onFavorite(server.id)}
                >
                  <StarIcon filled={favorite} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          icon={filter === 'favorites' && !query ? <StarIcon /> : <RvGlobeIcon />}
          title={filter === 'favorites' && !query ? 'Пока нет избранных' : 'Серверы не найдены'}
        >
          {filter === 'favorites' && !query
            ? 'Нажмите звёздочку рядом с нужным сервером.'
            : 'Измените запрос или выберите другой фильтр.'}
        </Empty>
      )}
    </>
  );
}

export function Subscription({
  membership,
  until,
  deviceCount,
  onPlans,
}: {
  membership: MembershipState;
  until: number;
  deviceCount: number;
  onPlans: () => void;
}) {
  return (
    <>
      <PanelHeading title="Подписка" />
      <section className="mv-membership" data-active={membership === 'active'}>
        <div className="mv-membership-top">
          <span className="mv-label">Текущий тариф</span>
          <RvCardIcon />
        </div>
        <h2>{membership === 'none' ? 'Нет подписки' : 'RICH VPN'}</h2>
        <p>
          {membership === 'active'
            ? `Действует до ${formatDate(until)}`
            : membership === 'expired'
              ? 'Срок действия истёк'
              : 'Оформите подписку для доступа к локациям.'}
        </p>
        <button type="button" className="btn mv-primary" onClick={onPlans}>
          {membership === 'none' ? 'Выбрать тариф' : 'Продлить подписку'}
        </button>
      </section>
      {membership !== 'none' && (
        <>
          <h2 className="mv-label mv-block-title">Использование</h2>
          <div className="mv-group mv-usage">
            <div>
              <span>Трафик</span>
              <strong>
                {traffic.used.toLocaleString('ru-RU')} / {traffic.limit} ГБ
              </strong>
            </div>
            <progress
              aria-label="Использованный трафик, ГБ"
              value={traffic.used}
              max={traffic.limit}
            />
            <div>
              <span>Устройства</span>
              <strong>
                {deviceCount} / {deviceLimit}
              </strong>
            </div>
            <progress
              aria-label="Использованные слоты устройств"
              value={deviceCount}
              max={deviceLimit}
            />
          </div>
        </>
      )}
    </>
  );
}
