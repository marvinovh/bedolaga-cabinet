// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
const { getSummary } = vi.hoisted(() => ({ getSummary: vi.fn() }));
vi.mock('@/api/raffles', () => ({ rafflesApi: { getSummary } }));
import { RaffleUserGate } from './RaffleUserGate';
afterEach(()=>{cleanup();vi.clearAllMocks();});
function mount(cached?: unknown) {
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  if(cached) client.setQueryData(['raffles-summary'],cached);
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/raffles/3']}><Routes>
    <Route path="/raffles/3" element={<RaffleUserGate><p>private raffle</p></RaffleUserGate>}/>
    <Route path="/" element={<p>home</p>}/>
  </Routes></MemoryRouter></QueryClientProvider>);
}
it('denies a direct user URL when disabled, even with cached enabled data', async()=>{
  getSummary.mockResolvedValue({enabled:false,has_visible:true});
  mount({enabled:true,has_visible:true});
  expect(screen.queryByText('private raffle')).toBeNull();
  expect(await screen.findByText('home')).toBeTruthy();
});
it('fails closed if the backend cannot confirm the module', async()=>{
  getSummary.mockRejectedValue(new Error('offline'));mount();
  expect(await screen.findByText('home')).toBeTruthy();
});
it('allows the protected screen when the administrator enables the module',async()=>{
  getSummary.mockResolvedValue({enabled:true,has_visible:true});mount();
  expect(await screen.findByText('private raffle')).toBeTruthy();
});
