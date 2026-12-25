// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { expect, it, vi, afterEach } from 'vitest';
import RenewSubscription from './RenewSubscription';
const m=vi.hoisted(()=>({balance:6000,renew:vi.fn(),generic:vi.fn()}));
vi.mock('@/components/subscription/manage/ScopedSubscriptionView',()=>({ScopedSubscriptionView:({privateRenewal}:any)=>privateRenewal({id:88,tariff_id:501,period_days:30,end_date:'2027-02-01',subscription_url:'https://example.test/own'})}));
vi.mock('@/api/balance',()=>({balanceApi:{getBalance:async()=>({balance_kopeks:m.balance})}}));
vi.mock('@/api/individualServer',()=>({individualServerApi:{getRenewalOptions:async()=>[{period_days:30,price_kopeks:10000}],renewSubscription:m.renew}}));
vi.mock('@/api/subscription',()=>({subscriptionApi:{getSubscription:m.generic,getRenewalOptions:m.generic,getPurchaseOptions:m.generic,renewSubscription:m.generic}}));
vi.mock('@/hooks/useCurrency',()=>({useCurrency:()=>({formatAmount:String,currencySymbol:'₽'})}));
vi.mock('@/hooks/useTheme',()=>({useTheme:()=>({isDark:true})}));
vi.mock('@/platform',()=>({useHaptic:()=>({impact:()=>{}})}));
vi.mock('@/components/WebBackButton',()=>({WebBackButton:()=>null}));
vi.mock('react-i18next',async (load)=>({...await load<typeof import('react-i18next')>(),useTranslation:()=>({t:(k:string)=>k})}));
afterEach(()=>{cleanup();vi.clearAllMocks();m.balance=6000;});
function TopUp(){const loc=useLocation();return <div>{decodeURIComponent(loc.search)}</div>}
function setup(){render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/subscriptions/88/renew?individualServer=1']}><Routes><Route path="/subscriptions/:subscriptionId/renew" element={<RenewSubscription/>}/><Route path="/balance/top-up" element={<TopUp/>}/></Routes></MemoryRouter></QueryClientProvider>);}
it.each([390,1360])('ordinary responsive screen shows 40 ₽ shortage, no debit, top-up returns to same private URL (%d)',async (width)=>{
Object.defineProperty(window,'innerWidth',{configurable:true,value:width});setup();
await screen.findByRole('heading',{name:'subscription.extend'});
expect(screen.queryByRole('dialog')).toBeNull();
expect((await screen.findAllByText(/40.*₽/)).length).toBeGreaterThan(0);
expect((screen.getByRole('button',{name:'subscription.extend'}) as HTMLButtonElement).disabled).toBe(true);
fireEvent.click(screen.getByRole('button',{name:'balance.topUp'}));
expect(await screen.findByText(/returnTo=\/subscriptions\/88\/renew\?individualServer=1/)).toBeTruthy();
expect(m.renew).not.toHaveBeenCalled();expect(m.generic).not.toHaveBeenCalled();
});
it('maps authoritative 402 to a shortfall while making only the exact scoped renewal call',async ()=>{
m.balance=10000;
m.renew.mockRejectedValue({response:{status:402,data:{detail:{code:'insufficient_balance',missing_kopeks:4000,cart_saved:false}}}});
setup();const renew=await screen.findByRole('button',{name:'subscription.extend'});
await waitFor(()=>expect((renew as HTMLButtonElement).disabled).toBe(false));fireEvent.click(renew);
expect(await screen.findByRole('button',{name:'balance.topUp'})).toBeTruthy();
expect(m.renew).toHaveBeenCalledWith(88,expect.any(String),'2027-02-01',30);
expect(m.generic).not.toHaveBeenCalled();
});
