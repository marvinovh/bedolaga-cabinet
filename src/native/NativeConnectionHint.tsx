import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hasInlineSettings, nativeAction } from './bridge';
export function NativeConnectionHint({waiting,retry}:{waiting:boolean;retry:()=>void}) {
  const {i18n}=useTranslation();const en=i18n.language.startsWith('en');
  const [visible,setVisible]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{
    setVisible(false);if(!waiting||!hasInlineSettings())return;
    let mounted=true;const timer=setTimeout(()=>{void nativeAction('vpnStatus').then(state=>{if(mounted && !(state as {connected:boolean}).connected)setVisible(true)}).catch(()=>{});},4000);
    return()=>{mounted=false;clearTimeout(timer)};
  },[waiting]);
  async function connect(){setBusy(true);setError('');try {
    const result=await nativeAction('enableVPN') as {connected:boolean};
    if(result.connected){setVisible(false);retry();}else setError(en?'VPN did not connect. Try again on the VPN tab.':'VPN не подключился. Попробуйте ещё раз на главной вкладке.');
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
  if(!visible)return null;
  return <aside className="native-connection-hint" role="status"><p>{en?'The cabinet is taking a while to load. Try turning on VPN to load your profile and subscriptions.':'Кабинет долго загружается. Попробуйте включить VPN, чтобы загрузить профиль и подписки.'}</p>
    <button className="btn btn-primary w-full" onClick={()=>void connect()} disabled={busy}>{busy?(en?'Connecting…':'Подключаем…'):(en?'Turn on VPN':'Включить VPN')}</button>{error&&<p role="alert" className="mt-3">{error}</p>}</aside>;
}
