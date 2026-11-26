import { createContext, useContext, useEffect, useState } from 'react';
import { safeLocal } from '@/utils/safeStorage';

export type TunnelPhase = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type MembershipState = 'active' | 'expired' | 'none';

export const servers = [
  { id: 'nl-01', country: 'Нидерланды', city: 'Амстердам', flag: '🇳🇱', latency: 28 },
  { id: 'de-01', country: 'Германия', city: 'Франкфурт', flag: '🇩🇪', latency: 36 },
  { id: 'fi-01', country: 'Финляндия', city: 'Хельсинки', flag: '🇫🇮', latency: 42 },
  { id: 'se-01', country: 'Швеция', city: 'Стокгольм', flag: '🇸🇪', latency: 47 },
  { id: 'nl-02', country: 'Нидерланды', city: 'Роттердам', flag: '🇳🇱', latency: 51 },
  { id: 'sg-01', country: 'Сингапур', city: 'Сингапур', flag: '🇸🇬', latency: 148 },
  { id: 'ch-01', country: 'Швейцария', city: 'Цюрих', flag: '🇨🇭', latency: null },
] as const;

export type Server = (typeof servers)[number];

export const plans = [
  { id: 'month', label: '1 месяц', months: 1, price: 299 },
  { id: 'quarter', label: '3 месяца', months: 3, price: 749 },
  { id: 'year', label: '12 месяцев', months: 12, price: 2390 },
] as const;

export type Plan = (typeof plans)[number];
export const deviceLimit = 3;
export const traffic = { used: 18.4, limit: 100 };
export const initialDevices = [
  { id: 'current', name: 'Этот телефон', detail: 'Текущее устройство' },
  { id: 'laptop', name: 'Ноутбук', detail: 'Демонстрационное устройство' },
];

export const initialPayments = [{ id: 'sample', date: Date.now() - 4 * 86_400_000, price: 299 }];
export const formatDate = (date: number) =>
  new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long' }).format(date);

const fastest = servers.reduce<Server>(
  (best, server) => ((server.latency ?? Infinity) < (best.latency ?? Infinity) ? server : best),
  servers[0],
);

export function resolveServer(selection: string): Server {
  return servers.find((server) => server.id === selection && server.latency !== null) ?? fastest;
}

export const DemoScope = createContext('mobile');

export function useDemoPreference<T>(name: string, fallback: T) {
  const scope = useContext(DemoScope);
  const key = `richvpn-${scope}-demo:${name}`;
  const [value, setValue] = useState(() => safeLocal.getJson<T>(key, fallback));
  useEffect(() => {
    safeLocal.setJson(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}

const delays = { connecting: 1350, reconnecting: 2050 };
const idle = { phase: 'idle', since: 0, fails: false } as const;

export function useDemoTunnel(auto: boolean, resume: boolean) {
  const [session, setSession] = useState<{
    phase: TunnelPhase;
    since: number;
    fails: boolean;
  }>(() => (auto && resume ? { ...idle, phase: 'connecting' } : idle));
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const lost = () => {
      setOnline(false);
      setSession((current) =>
        current.phase === 'idle' || current.phase === 'error'
          ? current
          : { phase: auto ? 'reconnecting' : 'error', since: 0, fails: false },
      );
    };
    const restored = () => setOnline(true);
    addEventListener('offline', lost);
    addEventListener('online', restored);
    return () => {
      removeEventListener('offline', lost);
      removeEventListener('online', restored);
    };
  }, [auto]);

  useEffect(() => {
    const { phase, fails } = session;
    if (phase !== 'connecting' && phase !== 'reconnecting') return;
    if (!online && phase === 'reconnecting') return;
    const timer = window.setTimeout(() => {
      setSession((current) =>
        current !== session
          ? current
          : fails || !online
            ? { ...idle, phase: 'error' }
            : { ...idle, phase: 'connected', since: Date.now() },
      );
    }, delays[phase]);
    return () => window.clearTimeout(timer);
  }, [session, online]);

  return {
    phase: session.phase,
    since: session.since,
    online,
    connect: (fails = false) => setSession({ ...idle, phase: 'connecting', fails }),
    reconnect: () => setSession({ ...idle, phase: 'reconnecting' }),
    disconnect: () => setSession(idle),
  };
}
