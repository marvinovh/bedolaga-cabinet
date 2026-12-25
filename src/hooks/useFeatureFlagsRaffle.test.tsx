// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
const { getSummary } = vi.hoisted(() => ({ getSummary: vi.fn() }));
vi.mock('@/store/auth',()=>({useAuthStore:(select:(state:unknown)=>unknown)=>select({isAuthenticated:true})}));
vi.mock('@/api/raffles',()=>({rafflesApi:{getSummary}}));
vi.mock('@/api/branding',()=>({brandingApi:{getGiftEnabled:async()=>({enabled:false})}}));
vi.mock('@/api/referral',()=>({referralApi:{getReferralTerms:async()=>({is_enabled:false})}}));
vi.mock('@/api/wheel',()=>({wheelApi:{getConfig:async()=>({is_enabled:false})}}));
vi.mock('@/api/contests',()=>({contestsApi:{getCount:async()=>({count:0})}}));
vi.mock('@/api/polls',()=>({pollsApi:{getCount:async()=>({count:0})}}));
import { useFeatureFlags } from './useFeatureFlags';
afterEach(()=>{cleanup();localStorage.clear();vi.clearAllMocks();});
function mount(){
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 const wrapper=({children}:{children:ReactNode})=><QueryClientProvider client={client}>{children}</QueryClientProvider>;
 return renderHook(()=>useFeatureFlags(),{wrapper});
}
it('does not advertise a disabled raffle section from stale localStorage',async()=>{
 localStorage.setItem('cabinet-feature-flags',JSON.stringify({hasRaffles:true}));
 getSummary.mockResolvedValue({enabled:false,has_visible:false});
 const {result}=mount();expect(result.current.hasRaffles).toBe(false);
 await waitFor(()=>expect(getSummary).toHaveBeenCalled());expect(result.current.hasRaffles).toBe(false);
});
it('shows navigation only when enabled and a visible raffle exists', async()=>{
 getSummary.mockResolvedValue({enabled:true,has_visible:true});const {result}=mount();
 await waitFor(()=>expect(result.current.hasRaffles).toBe(true));
});
