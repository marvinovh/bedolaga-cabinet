// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AxiosHeaders } from 'axios';
import { isNativeCabinet, nativeAction, nativeAdapter } from './bridge';
const config = () => ({ baseURL:'/api',url:'/cabinet/notifications',method:'patch',data:'{"news_enabled":false}',headers:new AxiosHeaders() });
afterEach(() => { delete window.webkit;vi.restoreAllMocks(); });
describe('native account transport', () => {
  it('uses the native handler without handing web code an authorization token', async () => {
    const postMessage=vi.fn().mockResolvedValue({status:200,data:{news_enabled:false}});
    window.webkit={messageHandlers:{richCabinet:{postMessage}}};
    const response=await nativeAdapter(config());
    expect(response.data).toEqual({news_enabled:false});
    expect(postMessage).toHaveBeenCalledWith({action:'api',path:'notifications',method:'PATCH',body:'{"news_enabled":false}'});
  });
  it('preserves backend status and field validation data', async () => {
    window.webkit={messageHandlers:{richCabinet:{postMessage:vi.fn().mockResolvedValue({status:422,data:{detail:'Invalid email'}})}}};
    await expect(nativeAdapter(config())).rejects.toMatchObject({response:{status:422,data:{detail:'Invalid email'}}});
  });
  it('does not send requests to other origins through the native session', async () => {
    const postMessage=vi.fn();window.webkit={messageHandlers:{richCabinet:{postMessage}}};
    await expect(nativeAdapter({...config(),url:'https://example.com/api/cabinet/auth/me'})).rejects.toThrow();
    expect(postMessage).not.toHaveBeenCalled();
  });
  it('requires an app bridge and reports rejected native actions', async () => {
    expect(isNativeCabinet()).toBe(false);await expect(nativeAction('connect')).rejects.toThrow();
    window.webkit={messageHandlers:{richCabinet:{postMessage:vi.fn().mockResolvedValue({status:400,data:{detail:'Subscription unavailable'}})}}};
    await expect(nativeAction('connect')).rejects.toThrow('Subscription unavailable');
  });
});
