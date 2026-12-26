import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { getCachedBranding, getLogoBlobUrl, isLogoPreloaded, preloadLogo } from '@/api/branding';
import { useBranding } from '@/hooks/useBranding';

interface BrandProps {
  /** Только значок без ссылки для использования внутри кнопок. */
  iconOnly?: boolean;
  className?: string;
  /** Размер квадрата лого, px */
  size?: number;
  /** Чёрный квадрат под лого (для лаймовой шапки) */
  onAccent?: boolean;
  onClick?: () => void;
  to?: string;
  /** Классы названия (кегль) — в шапке как на лендинге. */
  nameClassName?: string;
  /** Скругление квадрата лого, px */
  radius?: number;
}

/** Куда ведёт логотип: сайт сервиса (можно переопределить VITE_BRAND_HOME_URL). */
const BRAND_HOME_URL =
  (import.meta.env.VITE_BRAND_HOME_URL as string | undefined) || 'https://richvpn.fun';

/** Лого + название, с внутренней ссылкой для мобильной навигации. */
export function Brand({
  iconOnly = false,
  className,
  size = 36,
  onAccent = false,
  onClick,
  to,
  nameClassName,
  radius,
}: BrandProps) {
  const { appName, logoLetter, hasCustomLogo, logoUrl } = useBranding();
  const [loaded, setLoaded] = useState(() => Boolean(logoUrl && isLogoPreloaded()));
  // Branding can be cached before its image finishes loading.
  useEffect(() => {
    if (!hasCustomLogo || logoUrl) return;
    const cached = getCachedBranding();
    if (!cached) return;
    let active = true;
    void preloadLogo(cached).then(() => {
      if (active && getLogoBlobUrl()) setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [hasCustomLogo, logoUrl]);
  const name = (appName || '').trim();

  const linkProps = {
    onClick,
    'aria-label': name || 'Home',
    className: cn('flex min-w-0 shrink-0 items-center gap-2.5', className),
  };

  const content = (
    <>
      <span
        className={cn(
          'relative grid shrink-0 place-items-center overflow-hidden',
          // Своё лого рисуется как есть — без лаймовой подложки, иначе по углам
          // скруглённой картинки просвечивала зелёная рамка.
          hasCustomLogo && logoUrl
            ? 'bg-transparent'
            : onAccent
              ? 'bg-[#111] text-[rgb(var(--color-accent-500))]'
              : 'bg-accent-500 text-[#111]',
        )}
        style={{ width: size, height: size, borderRadius: radius ?? Math.round(size * 0.28) }}
      >
        <span
          className={cn(
            'rv-d absolute text-[22px] transition-opacity',
            hasCustomLogo && loaded ? 'opacity-0' : 'opacity-100',
          )}
        >
          {logoLetter}
        </span>
        {hasCustomLogo && logoUrl && (
          <img
            src={logoUrl}
            alt=""
            className={cn(
              'absolute h-full w-full object-contain transition-opacity',
              loaded ? 'opacity-100' : 'opacity-0',
            )}
            onLoad={() => setLoaded(true)}
          />
        )}
      </span>
      {!iconOnly && name && (
        <span
          className={cn(
            'truncate text-[22px] font-bold lowercase leading-none tracking-[-0.01em]',
            onAccent ? 'text-[#111]' : 'text-dark-50',
            nameClassName,
          )}
        >
          {name.replace(/\s+/g, '').toLowerCase()}
        </span>
      )}
    </>
  );

  if (iconOnly) return content;

  return to ? (
    <Link to={to} {...linkProps}>
      {content}
    </Link>
  ) : (
    <a href={BRAND_HOME_URL} {...linkProps}>
      {content}
    </a>
  );
}
