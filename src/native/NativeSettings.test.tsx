// @vitest-environment jsdom
import { cleanup,render,screen,fireEvent,waitFor } from '@testing-library/react';
import { afterEach,describe,it,expect,vi } from 'vitest';
import { PlatformProvider } from '../platform';
import { NativeSettings } from './NativeSettings';
const mock=vi.hoisted(()=>({action:vi.fn()}));
vi.mock('./bridge',()=>({nativeAction:mock.action}));
vi.mock('react-i18next',()=>({useTranslation:()=>({i18n:{language:'ru'},t:(key:string)=>key})}));
afterEach(()=>{cleanup();vi.clearAllMocks()});
const initial={killSwitch:false,appearance:'dark',appearanceByTime:false,updateHours:1,liveActivity:true,push:true,lock:false};
describe('inline app settings',()=>{
 it('uses the profile chapter and updates the actual native setting',async()=>{
   mock.action.mockImplementation(async(action:string,body?:Record<string,unknown>)=>action==='setSetting'?{...initial,[String(body?.key)]:body?.value}:initial);
   render(<PlatformProvider><NativeSettings/></PlatformProvider>);
   const kill=await screen.findByRole('switch',{name:'Kill Switch'});
   fireEvent.click(kill);
   await waitFor(()=>expect(mock.action).toHaveBeenCalledWith('setSetting',{key:'killSwitch',value:true}));
   expect(screen.getByRole('heading',{name:'Настройки'})).toBeTruthy();
   expect(screen.queryByText('На связи')).toBeNull();
   fireEvent.click(screen.getByRole('button',{name:'Маршрутизация'}));
   expect(mock.action).toHaveBeenCalledWith('settingsPage',{page:'routing'});
 });
 it('shows native failure and keeps the previous setting',async()=>{
   mock.action.mockImplementation(async(action:string)=>{if(action==='setSetting')throw Error('Permission denied');return initial});
   render(<PlatformProvider><NativeSettings/></PlatformProvider>);
   fireEvent.click(await screen.findByRole('switch',{name:'Защита приложения'}));
   expect(await screen.findByRole('alert')).toHaveProperty('textContent','Permission denied');
   expect(screen.getByRole('switch',{name:'Защита приложения'}).getAttribute('aria-checked')).toBe('false');
 });
});
