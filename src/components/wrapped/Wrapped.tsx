import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import api from '@/api/client';
import { useHeaderHeight } from '@/hooks/useHeaderHeight';
import { useAuthStore } from '@/store/auth';
import { BentoCard } from '@/components/ui/BentoCard';
import Sparkles from '@/components/ui/backgrounds/sparkles';
import {
  Brand,
  RvBoltIcon,
  RvShieldIcon,
  RvGlobeIcon,
  RvGiftIcon,
  RvRefreshIcon,
} from '@/components/rv';
import { ChevronRightIcon, CloseIcon, PauseIcon, PlayIcon } from '@/components/icons';
import './wrapped.css';

interface Summary {
  total: number;
  days: number;
  historyComplete?: boolean;
  record: string | null;
  recordBytes: number;
  months: number[];
  favorite: string | null;
  favoriteBytes: number;
  countries: number;
  top: { code: string; label: string; size: number }[];
  friends: number;
  bonus: number;
  bonus_days: number;
  purchases: number;
  renewals: number;
}
const names =
  typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames('ru', { type: 'region' }) : null;
const flag = (code: string) =>
  String.fromCodePoint(...Array.from(code, (c) => 127397 + c.charCodeAt(0)));
const num = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const gb = (n: number) => (n > 0 && n < 1e7 ? '< 0,01' : num(n / 1e9));
const shield =
  'M0 -181 Q10 -181 144 -129 Q163 -122 162 -96 L160 0 C157 86 83 152 0 181 C-83 152 -157 86 -160 0 L-162 -96 Q-163 -122 -144 -129 Q-10 -181 0 -181Z';
const orbit = 'M 0 -178 A 178 178 0 1 1 0 178 A 178 178 0 1 1 0 -178';
const shapes = [
  shield,
  'M-196 35 L65 -194 L15 -46 L195 -46 L-75 194 L-16 35 Z',
  orbit,
  'M-190 0 Q-145 -158 0 -174 Q145 -185 190 0 Q145 158 0 174 Q-145 185 -190 0Z',
  'M-116 -160 H116 Q160 -160 160 -116 V116 Q160 160 116 160 H-116 Q-160 160 -160 116 V-116 Q-160 -160 -116 -160Z',
  'M-190 -82 L-88 -174 L-8 -98 L97 -191 L192 -102 L192 94 L92 182 L0 106 L-103 191 L-190 90Z',
  'M0 170 C-340 -38 -106 -254 0 -122 C106 -254 340 -38 0 170Z',
  shield,
];

function Count({ value, decimal = false }: { value: number; decimal?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const format = (n: number) =>
    decimal ? (n > 0 && n < 0.01 ? '< 0,01' : num(n)) : num(Math.round(n));
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now();
    let frame = 0;
    function tick(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / 1650));
      if (ref.current) ref.current.textContent = format(value * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [value, decimal]);
  return <span ref={ref}>{format(value)}</span>;
}

function quantity(n: number, one: string, few: string, many: string) {
  const form = new Intl.PluralRules('ru').select(n);
  return form === 'one' ? one : form === 'few' ? few : many;
}

function slides(d: Summary) {
  const complete =
    d.historyComplete === true &&
    d.months?.length === 12 &&
    d.months.reduce((sum, value) => sum + value, 0) === d.total;
  const detail = complete ? 'За 2026 год' : 'По сохранившимся данным за 2026 год';
  const pages: { art: number; body: ReactNode; note: string }[] = [];
  function add(i: number, body: ReactNode, note = '') {
    pages.push({ art: i, body, note });
  }
  add(
    0,
    <>
      <RvShieldIcon className="rw-symbol" />
      <p>В этом году через Rich VPN прошло</p>
      <strong className="rv-num">
        <Count value={473.58} decimal />
      </strong>
      <b>ТБ трафика</b>
    </>,
  );
  add(
    1,
    <>
      <RvBoltIcon className="rw-symbol" />
      <p>Ваш трафик за 2026 год</p>
      <strong
        className="rv-num"
        style={{
          fontSize: 'min(' + Math.min(34, 207 / gb(d.total).length) + 'cqw,18dvh)',
        }}
      >
        <Count value={d.total / 1e9} decimal />
      </strong>
      <b>ГБ</b>
    </>,
    d.total ? 'По всем вашим подпискам' : 'В этом году трафика пока нет',
  );
  if (d.favorite) {
    add(
      2,
      <>
        <p>Любимая страна</p>
        <div className="rw-flag">{flag(d.favorite)}</div>
        <h2 className="rv-d">{names?.of(d.favorite) ?? d.favorite}</h2>
        <b>{gb(d.favoriteBytes)} ГБ</b>
      </>,
      detail,
    );
    add(
      3,
      <>
        <RvGlobeIcon className="rw-symbol" />
        <p>Стран в вашем маршруте</p>
        <strong className="rv-num">{d.countries}</strong>
        <b>{d.top.length === 3 ? 'Топ-3 локаций' : 'Локации по трафику'}</b>
        <div className="rw-list">
          {d.top.map((l, i) => (
            <div key={l.label + i}>
              <small>0{i + 1}</small>
              <span>
                <span className="rw-mini-flag">{flag(l.code)}</span> {l.label}
              </span>
              <em>{gb(l.size)} ГБ</em>
            </div>
          ))}
        </div>
      </>,
      detail,
    );
  }
  add(
    4,
    <>
      <p>Дней с Rich VPN</p>
      <strong className="rv-num">
        <Count value={d.days} />
      </strong>
      <div className="rw-dots" aria-hidden>
        {Array.from({ length: 365 }, (_, i) => (
          <i key={i} style={{ opacity: i < d.days ? 1 : 0.18 }} />
        ))}
      </div>
    </>,
    detail,
  );
  if (d.record) {
    const peak = Math.max(...d.months),
      month = d.months.indexOf(peak);
    const date = new Date(d.record + 'T12:00Z').toLocaleDateString('ru', {
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
    add(
      5,
      <>
        <p>{complete ? 'Самый активный месяц' : 'Больше всего трафика'}</p>
        <h2 className="rv-d">
          {new Date(2026, month, 1).toLocaleDateString('ru', { month: 'long' })}
        </h2>
        <b>{gb(peak)} ГБ</b>
        {complete && (
          <div className="rw-bars">
            {d.months.map((v, i) => (
              <div key={i}>
                <i
                  style={{
                    height: (v / peak) * 100 + '%',
                    background: i === month ? 'var(--rv-acc)' : '#ffffff65',
                    animationDelay: i * 40 + 'ms',
                  }}
                />
                <span>{'ЯФМАМИИАСОНД'[i]}</span>
              </div>
            ))}
          </div>
        )}
        <p>
          {complete ? 'Рекорд за день' : 'Максимум за день'} · {date}
        </p>
        <b>{gb(d.recordBytes)} ГБ</b>
      </>,
      detail,
    );
  }
  if (d.friends > 0)
    add(
      6,
      <>
        <RvGiftIcon className="rw-symbol" />
        <p>Друзей по вашему приглашению</p>
        <strong className="rv-num">
          <Count value={d.friends} />
        </strong>
        <p>Реферальные бонусы</p>
        <b>
          {num(d.bonus / 100)} ₽{d.bonus_days > 0 && ' + ' + d.bonus_days + ' дн.'}
        </b>
      </>,
    );
  add(
    7,
    <>
      <RvShieldIcon className="rw-symbol" />
      <h2 className="rv-d rw-final-title">Ваши подписки</h2>
      <div className="rw-payments">
        <div>
          <strong className="rv-num">{d.purchases}</strong>
          <span>{quantity(d.purchases, 'новая подписка', 'новые подписки', 'новых подписок')}</span>
        </div>
        <div>
          <strong className="rv-num">{d.renewals}</strong>
          <span>{quantity(d.renewals, 'продление', 'продления', 'продлений')}</span>
        </div>
      </div>
      {d.renewals > 0 && (
        <p className="rw-explain">В продления входят автоплатежи и ежедневная оплата тарифа.</p>
      )}
    </>,
    'Спасибо, что вы с Rich VPN!',
  );
  return pages;
}

export function Wrapped() {
  // Temporary preview: backend independently enforces the same administrator rule.
  const isAdmin = useAuthStore((state) => state.isAdmin === true);
  const [open, setOpen] = useState(false);
  if (!isAdmin) return null;
  return (
    <>
      <BentoCard
        as="button"
        hover
        className="rv-card-ink rv-topo rw-banner"
        onClick={() => setOpen(true)}
      >
        <Brand iconOnly size={44} />
        <span>
          <span className="rv-d">
            Rich Wrapped <span>2026</span>
          </span>
          <span>Ваши итоги года</span>
        </span>
        <ChevronRightIcon className="ml-auto h-5 w-5" />
      </BentoCard>
      {open && createPortal(<Stories close={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Stories({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { topSafeArea, bottomSafeArea } = useHeaderHeight();
  const uid = useAuthStore((s) => s.user?.id);
  const { data, isError, refetch } = useQuery({
    queryKey: ['wrapped26', uid],
    queryFn: async () => (await api.get<Summary>('/cabinet/wrapped/2026')).data,
    retry: 1,
    staleTime: 60000,
    refetchOnWindowFocus: false,
  });
  const [index, set] = useState(0);
  const [paused, pause] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hidden, hide] = useState(document.hidden);
  const touch = useRef(0);
  const pages = data ? slides(data) : [],
    page = pages[index],
    last = index === pages.length - 1;
  const next = () => set((i) => Math.min(i + 1, pages.length - 1));
  const prev = () => set((i) => Math.max(0, i - 1));
  useEffect(() => {
    const el = dialog.current!;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.showModal();
    const visibility = () => hide(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      el.close();
      document.body.style.overflow = old;
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="rw-dialog"
      aria-label="Rich Wrapped 2026"
      onCancel={close}
      onKeyDown={(e) => {
        if (!page) return;
        if (e.key === 'ArrowRight') next();
        if (e.key === 'ArrowLeft') prev();
      }}
    >
      <section
        className={'rw-stage' + (paused || hidden ? ' rw-stop' : '')}
        style={
          {
            paddingTop: 'calc(14px + max(env(safe-area-inset-top), ' + topSafeArea + 'px))',
            paddingBottom:
              'calc(20px + max(env(safe-area-inset-bottom), ' + bottomSafeArea + 'px))',
          } as CSSProperties
        }
      >
        <div className={'rw-art rw-art-' + page?.art} key={'art' + index} aria-hidden>
          <svg viewBox="-200 -200 400 400">
            <defs>
              <linearGradient id="rw-edge" x2=".28" y2="1">
                <stop stopColor="var(--rv-acc)" />
                <stop offset=".14" stopColor="var(--rv-acc)" stopOpacity=".74" />
                <stop offset=".48" stopColor="var(--rv-acc)" stopOpacity=".09" />
                <stop offset=".92" stopColor="var(--rv-acc)" stopOpacity=".68" />
                <stop offset="1" stopColor="var(--rv-acc)" />
              </linearGradient>
            </defs>
            {Array.from({ length: 10 }, (_, i) => (
              <path
                key={i}
                transform={'scale(' + Math.pow(0.82, i) + ') rotate(' + (i - 5) * 4 + ')'}
                fill="#070707"
                fillOpacity=".36"
                stroke="url(#rw-edge)"
                strokeWidth={i % 3 === 0 ? 5 : 1.75}
                d={shapes[page?.art ?? 0]}
              />
            ))}
          </svg>
        </div>
        {!paused && !hidden && (
          <div className="absolute inset-0 pointer-events-none">
            <Sparkles settings={{ particleColor: '#CDFB24', particleDensity: 320, maxSize: 1.6 }} />
          </div>
        )}
        <div className="rw-track">
          {pages.map((_, i) => (
            <div key={i}>
              <i
                key={index}
                className={i < index || last ? 'done' : i === index ? 'current' : ''}
                onAnimationEnd={i === index && !last ? next : undefined}
              />
            </div>
          ))}
        </div>
        <header>
          <button aria-label="Закрыть" onClick={close}>
            <CloseIcon />
          </button>
          <span className="rv-d">Rich Wrapped 2026</span>
          <button aria-label={paused ? 'Продолжить' : 'Пауза'} onClick={() => pause(!paused)}>
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>
        </header>
        {page ? (
          <>
            <div
              className="rw-main"
              onPointerDown={(e) => {
                touch.current = e.clientX;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={(e) => {
                const dx = e.clientX - touch.current;
                if (Math.abs(dx) > 40) {
                  if (dx < 0) next();
                  else prev();
                } else if (
                  e.clientX - e.currentTarget.getBoundingClientRect().left <
                  e.currentTarget.clientWidth * 0.32
                )
                  prev();
                else next();
              }}
            >
              <article key={index} aria-live="polite">
                {page.body}
              </article>
            </div>
            <footer>
              <small>{page.note}</small>
              <div>
                {index > 0 && (
                  <button aria-label="Назад" onClick={prev}>
                    <ChevronRightIcon className="rotate-180" />
                  </button>
                )}
                {last ? (
                  <>
                    <button aria-label="Смотреть снова" onClick={() => set(0)}>
                      <RvRefreshIcon className="w-5" />
                    </button>
                    <button className="btn-primary" onClick={close}>
                      В кабинет
                    </button>
                  </>
                ) : (
                  <button className="btn-primary" onClick={next}>
                    {index ? 'Дальше' : 'Мои итоги'}
                    <ChevronRightIcon />
                  </button>
                )}
              </div>
            </footer>
          </>
        ) : (
          <div className="rw-main">
            {isError ? (
              <button className="btn-primary" onClick={() => refetch()}>
                Загрузить ещё раз
              </button>
            ) : (
              'Собираем ваши итоги…'
            )}
          </div>
        )}
      </section>
    </dialog>
  );
}
