import { NativeConnectionHint } from './NativeConnectionHint';
import { NativeSettings } from './NativeSettings';
import { lazy, Suspense, useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { MemoryRouter, Routes, Route, Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { QueryClient, QueryClientProvider, useIsFetching } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PlatformProvider } from '../platform';
import { useAuthStore } from '../store/auth';
import { authApi } from '../api/auth';
import { themeColorsApi } from '../api/themeColors';
import { applyThemeColors } from '../hooks/useThemeColors';
import i18n, { i18nReady } from '../i18n';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { nativeAction, isNativeCabinet, hasInlineSettings, installNativeCapabilities } from './bridge';
import '../styles/globals.css';
import './native.css';

const Profile = lazy(() => import('../pages/Profile'));
const Subscriptions = lazy(() => import('../pages/Subscriptions'));
const Referral = lazy(() => import('../pages/Referral'));
const Subscription = lazy(() => import('../pages/SubscriptionScreen'));
const Devices = lazy(() => import('../pages/SubscriptionDevices'));
const Accounts = lazy(() => import('../pages/ConnectedAccounts'));
const PartnerApply = lazy(() => import('../pages/ReferralPartnerApply'));
const Withdrawal = lazy(() => import('../pages/ReferralWithdrawalRequest'));
const Purchase = lazy(() => import('../pages/SubscriptionPurchase'));
const Renew = lazy(() => import('../pages/RenewSubscription'));
const Balance = lazy(() => import('../pages/Balance'));
const TopUp = lazy(() => import('../pages/TopUpMethodSelect'));
const TopUpAmount = lazy(() => import('../pages/TopUpAmount'));
const TopUpResult = lazy(() => import('../pages/TopUpResult'));
const SavedCards = lazy(() => import('../pages/SavedCards'));

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 } } });
const requested = new URLSearchParams(location.search).get('screen');
const initialPath = requested === 'subscriptions' ? '/subscriptions' : requested === 'referral' ? '/referral' : '/profile';

// Set the app palette before React can paint settings or profile content.
if (hasInlineSettings()) {
  applyThemeColors({
    accent: '#CDFB24',
    darkBackground: '#111111',
    darkSurface: '#1B1B1B',
    darkText: '#F2F0E8',
    darkTextSecondary: '#9C9B93',
    lightBackground: '#F2F0E8',
    lightSurface: '#FFFFFF',
    lightText: '#111111',
    lightTextSecondary: '#64645E',
    success: '#CDFB24',
    warning: '#FFB020',
    error: '#FF6B5E',
  });
}

function Loading() { return <div className="native-loading" role="status" aria-label="Loading"><i /></div>; }

function ConnectSubscription() {
  const [params] = useSearchParams(); const { t } = useTranslation();
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const id = Number(params.get('sub'));
  async function connect() {
    if (!Number.isSafeInteger(id) || id <= 0) { setError(t('native.invalidSubscription', 'Подписка не найдена')); return; }
    setBusy(true);setError('');
    try { await nativeAction('connect', { subscriptionId: id }); }
    catch (e) { setError(e instanceof Error ? e.message : t('common.error')); }
    finally { setBusy(false); }
  }
  return <section className="rv-panel space-y-4 p-5"><h1 className="rv-d text-[38px]">{t('native.connectTitle', 'Подключить в RICH VPN')}</h1>
    <p className="text-dark-400">{t('native.connectDescription', 'Подписка будет выбрана в приложении. После этого вы сможете включить VPN на главном экране.')}</p>
    {error && <p role="alert" className="text-error-400">{error}</p>}
    <button className="btn btn-primary w-full" onClick={connect} disabled={busy}>{busy ? t('common.loading') : t('native.useSubscription', 'Использовать в RICH VPN')}</button>
  </section>;
}
function NativeRoutes({ profileReady = true }: { profileReady?: boolean }) {
  const { pathname } = useLocation();const navigate = useNavigate();const { t } = useTranslation();
  useEffect(() => { window.scrollTo(0,0); }, [pathname]);
  return <main className="native-page">
    {pathname !== initialPath && <button className="native-back" onClick={() => navigate(-1)}>← {t('common.back', 'Назад')}</button>}
    <Suspense fallback={<Loading />}><Routes>
      <Route path="/profile" element={profileReady ? <Profile /> : <Loading />} />
      <Route path="/profile/accounts" element={<Accounts />} />
      <Route path="/subscriptions" element={<Subscriptions />} />
      <Route path="/subscriptions/:subscriptionId" element={<Subscription />} />
      <Route path="/subscriptions/:subscriptionId/devices" element={<Devices />} />
      <Route path="/subscriptions/:subscriptionId/renew" element={<Renew />} />
      <Route path="/subscription/purchase" element={<Purchase />} />
      <Route path="/referral" element={<Referral />} />
      <Route path="/referral/partner/apply" element={<PartnerApply />} />
      <Route path="/referral/withdrawal/request" element={<Withdrawal />} />
      <Route path="/connection" element={<ConnectSubscription />} />
      <Route path="/balance" element={<Balance />} />
      <Route path="/balance/saved-cards" element={<SavedCards />} />
      <Route path="/balance/top-up" element={<TopUp />} />
      <Route path="/balance/top-up/result" element={<TopUpResult />} />
      <Route path="/balance/top-up/:methodId" element={<TopUpAmount />} />
      <Route path="*" element={<section className="space-y-4"><p>{t('native.openCabinet', 'Открыть этот раздел в кабинете')}</p><button className="btn btn-secondary" onClick={() => void nativeAction('open', { url: 'https://web.richvpn.fun' + pathname })}>{t('common.open', 'Открыть')}</button></section>} />
    </Routes></Suspense>
    {pathname === '/profile' && hasInlineSettings() && <NativeSettings />}
    {profileReady && pathname === '/profile' && <nav className="native-profile-actions" aria-label="RICH VPN">
      <Link to="/referral" className="btn btn-secondary">{t('nav.referral', 'Реферальная программа')}</Link>
      {!hasInlineSettings() && <button className="btn btn-secondary" onClick={() => void nativeAction('settings')}>{t('native.settings', 'Настройки приложения')}</button>}
      <button className="btn btn-secondary" onClick={() => void nativeAction('open', { url: 'https://t.me/richvpnsup_bot' })}>{t('nav.support', 'Поддержка')}</button>
    </nav>}
  </main>;
}

function NativeApp() {
  const [ready,setReady] = useState(false);const [error,setError] = useState('');
  const fetching=useIsFetching();const authenticated=useAuthStore(state=>state.isAuthenticated);
  async function boot() {
    setError('');
    try {
      if (!isNativeCabinet()) throw new Error('Откройте эту страницу в приложении RICH VPN');
      if (!hasInlineSettings()) {
        void themeColorsApi.getColors().then(applyThemeColors).catch(() => {});
      }
      const user = await authApi.getMe();
      useAuthStore.setState({ user, isAuthenticated:true, isLoading:false, isAdmin:false });
      await i18nReady;
      i18n.addResourceBundle('en','translation',{native:{settingsDescription:'VPN and app settings.',useSubscription:'Use in RICH VPN',selected:'Selected',settings:'App settings',invalidSubscription:'Subscription not found',connectTitle:'Connect in RICH VPN',connectDescription:'This subscription will be selected in the app. You can then turn on VPN on the home screen.',openCabinet:'Open this section in the cabinet'}},true,true);
      installNativeCapabilities();setReady(true);
      void nativeAction('ready');
    } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось загрузить кабинет'); void nativeAction('ready').catch(() => {}); }
  }
  useEffect(() => { void boot(); const refresh=() => void client.invalidateQueries({queryKey:['subscriptions-list']}); window.addEventListener('richNativeSelectionChanged',refresh); return () => window.removeEventListener('richNativeSelectionChanged',refresh); }, []);
  const retry=()=>{if(!ready)void boot();void client.invalidateQueries()};
  if(ready&&!authenticated)return <section className="native-error" role="status"><h1 className="rv-d text-[36px]">{i18n.language.startsWith('en')?'You have signed out':'Вы вышли из кабинета'}</h1><p>{i18n.language.startsWith('en')?'Sign in again using Telegram. Your VPN subscriptions remain on this device.':'Войдите снова через Telegram. Ваши VPN-подписки остались на устройстве.'}</p></section>;
  const inlineProfile = requested === 'profile' && hasInlineSettings();
  const errorContent = error && <div className="native-error"><p role="alert">{error}</p><button className="btn btn-primary" onClick={()=>void boot()}>Повторить</button></div>;
  return <>
    <NativeConnectionHint waiting={!ready||fetching>0} retry={retry}/>
    {inlineProfile ? <>
      {errorContent}
      <MemoryRouter initialEntries={[initialPath]}><NativeRoutes profileReady={ready}/></MemoryRouter>
    </> : errorContent || (!ready ? <Loading/> : <MemoryRouter initialEntries={[initialPath]}><NativeRoutes/></MemoryRouter>)}
  </>;

}
if(isNativeCabinet())void nativeAction('ready').catch(()=>{});
ReactDOM.createRoot(document.getElementById('root')!).render(
  <ErrorBoundary><QueryClientProvider client={client}><PlatformProvider><NativeApp /></PlatformProvider></QueryClientProvider></ErrorBoundary>,
);
