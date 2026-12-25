import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { statsApi } from '@/api/admin';
import { uiLocale } from '@/utils/uiLocale';

const PAGE_SIZE = 20;

export function MassPushHistory() {
  const titleId = useId();
  const [page, setPage] = useState(0);
  const history = useQuery({
    queryKey: ['rich-app-push-history', 'mass', page],
    queryFn: () => statsApi.getRichAppPushHistory(page * PAGE_SIZE, undefined, 'mass'),
  });
  const locale = uiLocale();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const numberFormat = new Intl.NumberFormat(locale);
  const pageCount = Math.max(1, Math.ceil((history.data?.total ?? 0) / PAGE_SIZE));

  return (
    <section aria-labelledby={titleId} className="mt-5 space-y-3 border-t border-dark-700 pt-4">
      <h3 id={titleId} className="font-bold text-dark-100">История массовых пушей</h3>
      <p className="text-xs text-dark-400">
        «Принято» означает, что Apple или Firebase приняли уведомление к отправке. Это не подтверждает
        показ на устройстве.
      </p>
      {history.isPending && <p role="status" className="text-sm text-dark-400">Загружаем историю…</p>}
      {history.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-error-400">Не удалось загрузить историю.</p>
          <button type="button" className="btn-secondary" onClick={() => void history.refetch()}>
            Повторить
          </button>
        </div>
      )}
      {history.data?.total === 0 && <p className="text-sm text-dark-400">Массовых рассылок пока нет.</p>}
      {history.data?.items.map((item) => (
        <details key={item.id} className="rounded-lg border border-dark-700 p-3 text-sm text-dark-300">
          <summary className="cursor-pointer break-words text-dark-100">
            <span className="font-semibold">{item.title}</span>
            <span className="mt-1 block text-xs text-dark-400">
              <time dateTime={item.created_at}>{dateFormat.format(new Date(item.created_at))}</time>
              {' · '}
              {item.admin_name || (item.admin_id != null ? `Админ #${item.admin_id}` : 'Админ не указан')}
            </span>
            <span className="mt-1 block text-xs tabular-nums">
              Принято: {numberFormat.format(item.sent)} из {numberFormat.format(item.total)}
              {' · '}Ошибок: {numberFormat.format(item.failed)}
            </span>
          </summary>
          <p className="mt-2 whitespace-pre-wrap break-words">{item.body}</p>
        </details>
      ))}
      {(page > 0 || pageCount > 1) && (
        <nav aria-label="Страницы истории пушей" className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary" disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}>Назад</button>
          <span className="text-xs text-dark-400">
            {history.data ? `${page + 1} / ${pageCount}` : page + 1}
          </span>
          <button type="button" className="btn-secondary" disabled={page + 1 >= pageCount}
            onClick={() => setPage((value) => value + 1)}>Далее</button>
        </nav>
      )}
    </section>
  );
}

