import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminUsersApi } from '@/api/adminUsers';
import { statsApi } from '@/api/admin';
import type { UserDetailResponse } from '@/api/adminUsers';
import { usePermissionStore } from '@/store/permissions';

export function RichAppUserPanel({ user }: { user: UserDetailResponse }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const client = useQueryClient();
  const canSend = usePermissionStore((state) => state.hasPermission('broadcasts:send'));
  const requests = useQuery({
    queryKey: ['rich-app-requests', user.id, user.subscriptions.map((sub) => sub.id)],
    queryFn: async () => {
      const ids = user.subscriptions.map((sub) => sub.id);
      const pages = await Promise.all((ids.length ? ids : [undefined]).map((id) =>
        adminUsersApi.getSubscriptionRequestHistory(user.id, id, 0, 100),
      ));
      return pages.flatMap((page) => page.records)
        .filter((record) => record.userAgent?.toLowerCase().startsWith('rich vpn app/'))
        .sort((a, b) => Date.parse(b.requestAt) - Date.parse(a.requestAt));
    },
  });
  const history = useQuery({
    queryKey: ['rich-app-user-push-history', user.id],
    queryFn: () => statsApi.getRichAppPushHistory(0, user.id),
    enabled: canSend,
  });
  const send = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await statsApi.sendRichAppPush(title.trim(), body.trim(), user.id);
      setMessage(`Отправлено: ${result.sent}. Ошибок: ${result.failed}.`);
      setTitle('');
      setBody('');
      await client.invalidateQueries({ queryKey: ['rich-app-user-push-history', user.id] });
      await client.invalidateQueries({ queryKey: ['rich-app-push-history'] });
    } catch {
      setMessage('Не удалось отправить push. Проверьте, что у пользователя включены уведомления.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-2xl border border-dark-700 bg-dark-900 p-5 space-y-4">
      <h2 className="text-lg font-bold text-dark-100">Rich VPN App</h2>
      <div className="text-sm text-dark-300">
        <p>Последний запрос подписки из приложения: {requests.data?.[0]
          ? new Date(requests.data[0].requestAt).toLocaleString('ru-RU') : 'нет данных'}</p>
        <p className="text-xs text-dark-500">Это использование приложения, а не время VPN-сессии.</p>
        {requests.data && requests.data.length > 0 && <details className="mt-2">
          <summary className="cursor-pointer">История запросов ({requests.data.length})</summary>
          <ul className="mt-2 space-y-1">{requests.data.map((record) => <li key={record.id}>
            {new Date(record.requestAt).toLocaleString('ru-RU')} · {record.userAgent}
          </li>)}</ul>
        </details>}
      </div>
      {canSend && <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <h3 className="font-semibold text-dark-100">Индивидуальное push уведомление</h3>
        <input className="input w-full" aria-label="Заголовок push" placeholder="Заголовок" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} required />
        <textarea className="input w-full" aria-label="Текст push" placeholder="Текст уведомления" value={body} onChange={(event) => setBody(event.target.value)} maxLength={500} required />
        <button className="btn btn-primary" type="submit" disabled={busy || !title.trim() || !body.trim()}>Отправить push</button>
        {message && <p role="status" className="text-sm text-dark-300">{message}</p>}
      </form>}
      {canSend && <div className="text-sm text-dark-300">
        <h3 className="font-semibold text-dark-100">История push для пользователя</h3>
        {history.data?.items.length ? <ul className="mt-2 space-y-2">{history.data.items.map((item) => <li key={item.id}>
          {new Date(item.created_at).toLocaleString('ru-RU')} · {item.admin_name || `#${item.admin_id}`} · {item.title} · устройств: {item.total}
        </li>)}</ul> : <p>Отправок нет</p>}
      </div>}
    </section>
  );
}
