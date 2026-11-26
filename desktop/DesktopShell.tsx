import { useEffect, useState } from 'react';
import { PiArrowsIn, PiArrowsOut, PiWindowsLogo, PiAppleLogo } from 'react-icons/pi';
import { Link, NavLink, useLocation } from 'react-router';
import { CogIcon, UserIcon } from '@/components/icons';
import { RvCardIcon, RvGlobeIcon, RvShieldIcon } from '@/components/rv/icons';
import brand from '../mobile/brand.png';
import { useDemoPreference } from '../mobile/demo';
import type { VpnShellProps } from '../mobile/MobileApp';

const platforms = [
  { id: 'windows', label: 'Windows', Icon: PiWindowsLogo },
  { id: 'macos', label: 'macOS', Icon: PiAppleLogo },
] as const;
type Platform = (typeof platforms)[number]['id'];

const sections = [
  { href: '/', name: 'Подключение', Icon: RvShieldIcon },
  { href: '/locations', name: 'Локации', Icon: RvGlobeIcon },
  { href: '/subscription', name: 'Подписка', Icon: RvCardIcon },
  { href: '/profile', name: 'Профиль', Icon: UserIcon },
  { href: '/profile/settings', name: 'Настройки', Icon: CogIcon },
] as const;

function initialPlatform(): Platform {
  return /Macintosh|MacIntel/.test(`${navigator.userAgent} ${navigator.platform}`)
    ? 'macos'
    : 'windows';
}

export function DesktopShell({ children, onDemo }: VpnShellProps) {
  const location = useLocation();
  const [platform, setPlatform] = useDemoPreference<Platform>('platform', initialPlatform());
  const [fullscreen, setFullscreen] = useState(false);
  const title = sections.find((section) => section.href === location.pathname)?.name ?? 'RICH VPN';

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === document.documentElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        // Keep portaled dialogs inside the fullscreen document.
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browsers can disable fullscreen inside embedded previews.
    }
  }

  return (
    <div className="mv-app dv-shell" data-platform={platform}>
      <header className="dv-preview-bar">
        <span className="dv-preview-label">Десктопное приложение</span>
        <div className="dv-platforms" role="group" aria-label="Оформление платформы">
          {platforms.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={platform === id}
              onClick={() => setPlatform(id)}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="dv-frame">
        <div className="dv-titlebar">
          <Link to="/" className="dv-window-brand" aria-label="RICH VPN, главный экран">
            <img src={brand} alt="" width="28" height="28" />
            <span>richvpn</span>
          </Link>
          <span className="dv-window-title">{title}</span>
          <div className="dv-window-actions">
            <button type="button" onClick={onDemo} className="dv-demo">
              <i aria-hidden="true" />
              Демо-режим
            </button>
            {document.fullscreenEnabled && (
              <button
                type="button"
                className="dv-fullscreen"
                onClick={() => void toggleFullscreen()}
                aria-label={fullscreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'}
              >
                {fullscreen ? (
                  <PiArrowsIn aria-hidden="true" />
                ) : (
                  <PiArrowsOut aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
        <div className="dv-workspace">
          <aside className="dv-sidebar">
            <nav aria-label="Основная навигация" className="dv-navigation">
              {sections.map(({ href, name, Icon }) => (
                <NavLink key={href} to={href} end title={name} aria-label={name}>
                  <Icon className="dv-nav-icon" />
                  <span>{name}</span>
                </NavLink>
              ))}
            </nav>
          </aside>
          {children}
        </div>
      </div>
    </div>
  );
}
