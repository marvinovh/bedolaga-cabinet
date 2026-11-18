import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { usePermissionStore } from '@/store/permissions';
import { useAuthStore } from '@/store/auth';
import { displayName } from '@/utils/displayName';
import { safeLocal } from '@/utils/safeStorage';
import { STORAGE_KEYS } from '@/config/constants';
import { Brand } from '@/components/rv';
import { ChevronRightIcon, PinIcon, SearchIcon, UnpinIcon, XIcon } from '@/components/icons';
import { icons, sections, type AdminNavItem } from './adminNav';

function readPins(key: string): string[] {
  const stored = safeLocal.getJson<unknown>(key, []);
  return Array.isArray(stored)
    ? [...new Set(stored.filter((route): route is string => typeof route === 'string'))]
    : [];
}

export function AdminSidebar({
  drawerOpen,
  onClose,
}: {
  drawerOpen: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const { hasPermission } = usePermissionStore();
  const user = useAuthStore((s) => s.user);
  const storageKey = `${STORAGE_KEYS.ADMIN_NAV_PINS}:${user?.id ?? 'guest'}`;
  const [pins, setPins] = useState(() => readPins(storageKey));
  const [query, setQuery] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const navigation = useRef<HTMLElement>(null);

  const groups = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => hasPermission(item.permission)),
    }))
    .filter((section) => section.items.length);
  const allowedItems = groups.flatMap((group) => group.items);
  const activeRoute = allowedItems.reduce((active, { to }) => {
    const matches = pathname === to || pathname.startsWith(`${to}/`);
    return matches && to.length > active.length ? to : active;
  }, '');
  const pinnedItems = pins.flatMap((route) => {
    const item = allowedItems.find((candidate) => candidate.to === route);
    return item ? [item] : [];
  });
  const search = query.trim().toLocaleLowerCase(i18n.language);
  const matchesSearch = (item: AdminNavItem) =>
    !search || t(item.name).toLocaleLowerCase(i18n.language).includes(search);
  const filteredGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !pins.includes(item.to) && matchesSearch(item)),
    }))
    .filter((group) => group.items.length);
  const hasSearchResults = filteredGroups.length > 0 || pinnedItems.some(matchesSearch);

  const togglePin = (route: string) => {
    const next = pins.includes(route) ? pins.filter((pin) => pin !== route) : [...pins, route];
    setPins(next);
    safeLocal.setJson(storageKey, next);
    navigation.current?.focus({ preventScroll: true });
  };

  function renderItem(item: AdminNavItem, fromPinnedList = false) {
    const label = t(item.name);
    const active = activeRoute === item.to;
    const pinLabel = t(fromPinnedList ? 'admin.sidebar.unpin' : 'admin.sidebar.pin', {
      name: label,
    });
    const Pin = fromPinnedList ? UnpinIcon : PinIcon;

    return (
      <li
        key={item.to}
        className={cn(
          'group flex items-center rounded-[10px] text-sm',
          active
            ? 'bg-accent-500 font-bold text-[#111]'
            : 'font-medium text-[#D8D7CF] hover:bg-[#1B1B1B] focus-within:bg-[#1B1B1B]',
        )}
      >
        <Link
          to={item.to}
          aria-current={active ? 'page' : undefined}
          title={label}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 lg:min-h-9"
        >
          <span className="h-4 w-4 shrink-0 opacity-80 [&>svg]:h-4 [&>svg]:w-4" aria-hidden="true">
            {icons[item.icon]}
          </span>
          <span className="truncate">{label}</span>
        </Link>
        <button
          type="button"
          onClick={() => togglePin(item.to)}
          aria-label={pinLabel}
          title={pinLabel}
          className={cn(
            'grid h-11 w-11 shrink-0 place-items-center rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 lg:h-9 lg:w-9',
            active ? 'hover:bg-black/10' : 'hover:bg-white/10',
            !fromPinnedList &&
              '[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
          )}
        >
          <Pin className="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    );
  }

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 w-full flex-col gap-3 overflow-hidden overscroll-y-contain bg-[#0B0B0B] px-3 pb-6 pt-[max(18px,env(safe-area-inset-top))] text-[#E9E7DF] lg:z-40 lg:flex lg:w-[264px] lg:border-r-2 lg:border-[#222] lg:pt-[18px]',
        drawerOpen ? 'z-[70] flex' : 'hidden',
      )}
      onClickCapture={(e) => {
        if (drawerOpen && (e.target as HTMLElement).closest('a')) onClose();
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-1.5">
        <Brand
          to={drawerOpen ? '/' : undefined}
          size={34}
          className="[&>span:last-child]:!text-[#F2F0E8]"
        />
        <div className="flex items-center gap-2">
          <span className="rv-badge rv-badge-lime !rotate-0">{t('rv.admin.badge')}</span>
          {drawerOpen && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="grid h-10 w-10 place-items-center rounded-xl border-2 border-[#2A2A2A] text-[#F2F0E8] lg:hidden"
            >
              <XIcon className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 rounded-xl border-2 border-[#2A2A2A] bg-[#1B1B1B] pl-3 pr-1 text-sm text-[#8E8D86] focus-within:border-accent-500">
        <SearchIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <input
          ref={searchInput}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('admin.panel.searchPlaceholder')}
          placeholder={t('admin.panel.searchPlaceholder')}
          className="min-h-10 min-w-0 flex-1 bg-transparent text-[#F2F0E8] outline-none placeholder:text-[#8E8D86]"
        />
        <button
          type="button"
          aria-label={t('admin.sidebar.clearSearch')}
          title={t('admin.sidebar.clearSearch')}
          className={cn(
            'grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#F2F0E8] hover:bg-white/10',
            !query && 'invisible',
          )}
          onClick={() => {
            setQuery('');
            searchInput.current?.focus();
          }}
        >
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        ref={navigation}
        tabIndex={-1}
        aria-label={t('admin.nav.title')}
        className="flex min-h-0 flex-1 flex-col focus:outline-none"
      >
        {pinnedItems.length > 0 && (
          <section
            aria-label={t('admin.sidebar.pinned')}
            className="mb-2 max-h-[35%] shrink-0 overflow-y-auto overscroll-y-contain border-b border-[#2A2A2A] pb-2 [scrollbar-width:thin]"
          >
            <h2 className="px-2.5 pb-1 text-xs font-bold text-accent-400">
              {t('admin.sidebar.pinned')}
            </h2>
            <ul className="space-y-0.5">{pinnedItems.map((item) => renderItem(item, true))}</ul>
          </section>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-y-contain pr-1 [scrollbar-width:thin]">
          {filteredGroups.map((group) => (
            <section key={group.id}>
              <h2 className="px-2.5 pb-1 text-xs font-bold text-[#A8A79F]">{t(group.titleKey)}</h2>
              <ul className="space-y-0.5">{group.items.map((item) => renderItem(item))}</ul>
            </section>
          ))}
          {search && !hasSearchResults && (
            <p role="status" className="px-2.5 py-2 text-sm text-[#A8A79F]">
              {t('admin.sidebar.noResults')}
            </p>
          )}
        </div>
      </nav>

      <div className="shrink-0 border-t-2 border-[#222] pt-3">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium text-[#D8D7CF] hover:bg-[#1B1B1B]"
        >
          <ChevronRightIcon className="h-4 w-4 rotate-180" />
          {t('rv.admin.toCabinet')}
        </Link>
        <div className="mt-2 flex items-center gap-2.5 px-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-500 text-sm font-bold text-[#111]">
            {(displayName(user) || '?').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-[#F2F0E8]">
              {displayName(user)}
            </span>
            {user?.username && (
              <span className="block truncate text-xs text-[#8E8D86]">@{user.username}</span>
            )}
          </span>
        </div>
      </div>
    </aside>
  );
}
