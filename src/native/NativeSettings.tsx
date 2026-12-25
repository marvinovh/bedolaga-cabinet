import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '../components/primitives/Switch';
import { ShieldIcon, ChevronRightIcon } from '../components/icons';
import { nativeAction } from './bridge';

type Settings = {killSwitch:boolean;appearance:string;appearanceByTime:boolean;updateHours:number;liveActivity:boolean;push:boolean;lock:boolean;icons?:Record<string,string>};
export function NativeSettings() {
  const { i18n }=useTranslation();const en=i18n.language.startsWith('en');
  const text=(ru:string,english:string)=>en?english:ru;
  const [values,setValues]=useState<Settings>();const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const requestVersion = useRef(0);
  const saving = useRef(false);
  useEffect(() => {
    let mounted = true;
    async function refresh() {
      if (saving.current) return;
      const version = ++requestVersion.current;
      try {
        const state = await nativeAction('settingsState') as Settings;
        if (mounted && version === requestVersion.current) setValues(state);
      } catch (error) {
        if (mounted && version === requestVersion.current) {
          setError(error instanceof Error ? error.message : String(error));
        }
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    void refresh();
    window.addEventListener('richNativeSettingsChanged', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      mounted = false;
      window.removeEventListener('richNativeSettingsChanged', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  async function change(key:keyof Settings,value:boolean|string|number) {
    saving.current = true;
    ++requestVersion.current;
    setBusy(true);setError('');try {setValues(await nativeAction('setSetting',{key,value}) as Settings)}
    catch(e){setError(e instanceof Error?e.message:text('Не удалось сохранить настройку','Could not save setting'));}
    finally {saving.current = false;setBusy(false);}
  }
  function toggle(key:keyof Settings,label:string,detail?:string,icon?:ReactNode) {
    return <div className={icon ? "native-setting-row native-setting-icon-row" : "native-setting-row"}><div className="min-w-0 flex-1"><p className="flex items-center gap-2 font-bold text-dark-100">{icon}{label}</p>{detail&&<p className="mt-1 text-sm text-dark-400">{detail}</p>}</div>
      <Switch aria-label={label} checked={Boolean(values?.[key])} onCheckedChange={v=>void change(key,v)} disabled={busy}/></div>;
  }
  return <div className="native-settings native-settings-full">
    {!values ? <p role="status" className="text-dark-400">{error||text('Загружаем настройки…','Loading settings…')}</p> : <>
      {toggle('killSwitch','Kill Switch',undefined,<ShieldIcon className="h-5 w-5 text-accent-400"/>)}
      <div className="native-setting-tools">{[['routing',text('Маршрутизация','Routing')],['dns','DNS'],['logs',text('Журнал туннеля Xray','Xray tunnel log')]].map(([page,label])=><button key={page} className="native-setting-link" onClick={()=>void nativeAction('settingsPage',{page})}><span className="native-setting-link-label">{values.icons?.[page]&&<img className="native-setting-icon" src={values.icons[page]} alt="" />}{label}</span><ChevronRightIcon/></button>)}</div>
      <div className="native-setting-row block"><p className="mb-3 font-bold text-dark-100">{text('Тема приложения','App appearance')}</p>
        <div className="rv-seg native-appearance" role="group" aria-label={text('Тема приложения','App appearance')}>
          {['system','dark','light'].map((value,index)=><button key={value} className={values.appearance===value?'on':undefined} aria-pressed={values.appearance===value} disabled={busy} onClick={()=>void change('appearance',value)}>{[text('Системная','System'),text('Тёмная','Dark'),text('Светлая','Light')][index]}</button>)}
        </div>
      </div>
      {toggle('appearanceByTime',text('Менять тему по времени','Change appearance by time'),text('Светлая с 07:00 до 19:00, тёмная вечером и ночью.','Light from 07:00 to 19:00; dark in the evening and at night.'))}
      <div className="native-setting-row native-update-row"><div className="min-w-0 flex-1"><label className="font-bold text-dark-100" htmlFor="native-update-hours">{text('Автообновление подписок','Subscription auto-update')}</label><p className="mt-1 text-sm text-dark-400">{text('Обновлять локации и правила.','Refresh locations and rules.')}</p></div>
        <select id="native-update-hours" className="input native-update-select !w-auto !py-2" value={values.updateHours} onChange={e=>void change('updateHours',Number(e.target.value))} disabled={busy}>{[0,1,6,12,24,72].map(v=><option key={v} value={v}>{v===0?text('Вручную','Manually'):en?`${v}h`:`${v} ч`}</option>)}</select>
      </div>
      {toggle('liveActivity','Live Activity',text('VPN на экране блокировки и в Dynamic Island.','VPN on your Lock Screen and Dynamic Island.'))}
      {toggle('push',text('Push-уведомления','Push notifications'),text('Напомним об окончании подписки и остатке трафика.','Reminders about subscription expiry and remaining traffic.'))}
      {toggle('lock',text('Защита приложения','App lock'),text('Face ID, Touch ID или код устройства.','Face ID, Touch ID or device passcode.'))}
      <div className="native-setting-tools">{[['statistics',text('Статистика','Statistics')],['diagnostics',text('Диагностика','Diagnostics')],['privacy',text('Конфиденциальность','Privacy')],['licenses',text('Лицензии','Licenses')],['about',text('О приложении','About')]].map(([page,label])=><button key={page} className="native-setting-link" onClick={()=>void nativeAction('settingsPage',{page})}>{label}<ChevronRightIcon/></button>)}</div>
      {error&&<p role="alert" className="text-sm text-error-400">{error}</p>}
    </>}
  </div>;
}
