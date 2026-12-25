// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DangerZone } from './userDetail/DangerZone';
import { isPersonalAdminSubscription, terminatePersonalAdminSubscription } from './personalSubscriptionTermination';
const m=vi.hoisted(()=>({confirm:vi.fn(),terminate:vi.fn()}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(v:string)=>v.split('.').slice(-1)[0]})}));
vi.mock('@/components/data-display',()=>({Card:'section'}));
vi.mock('@/api/adminIndividualServers',()=>({adminIndividualServers:{terminate:m.terminate}}));
vi.mock('@/platform/hooks/useNativeDialog',()=>({useDestructiveConfirm:()=>m.confirm}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
const sub={id:42,individual_server_request_id:19,can_terminate_subscription:true};
it('ordinary and personal use one confirmation and control; no personal hard delete',async()=>{
m.confirm.mockResolvedValue(false);
render(<DangerZone busy={false} canCancel canDelete={false} onDelete={vi.fn()} onCancel={()=>terminatePersonalAdminSubscription(sub,'safe').then(()=>true)} />);
expect(screen.queryByRole('button',{name:'deleteButton'})).toBeNull();
fireEvent.click(screen.getByRole('button',{name:'cancelButton'}));
await waitFor(()=>expect(m.confirm).toHaveBeenCalledWith('cancelSubscription','cancel','cancelTitle'));
expect(m.terminate).not.toHaveBeenCalled();
});
it('only calls the scoped IDs and accepts a verified terminal result',async()=>{
m.terminate.mockResolvedValue({id:19,subscription_id:42,subscription_termination_status:'cancelled'});
expect(await terminatePersonalAdminSubscription(sub,'safe')).toBe('cancelled');expect(m.terminate).toHaveBeenCalledExactlyOnceWith(19,42);
});
it('does not trust legacy name as authorization and uses safe errors for mismatches',async()=>{
m.terminate.mockResolvedValue({id:19,subscription_id:999,subscription_termination_status:'cancelled'});
await expect(terminatePersonalAdminSubscription(sub,'safe')).rejects.toThrow('safe');
await expect(terminatePersonalAdminSubscription({...sub,individual_server_request_id:null},'safe')).rejects.toThrow('safe');
expect(m.terminate).toHaveBeenCalledOnce();
expect(isPersonalAdminSubscription({tariff_name:'Индивидуальный сервер'})).toBe(true);
expect(isPersonalAdminSubscription({tariff_name:'Ультима'})).toBe(false);
});

it('uses the standard delete control with personal archive wording and respects confirmation',async()=>{
  const remove=vi.fn().mockResolvedValue(true);
  m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<DangerZone busy={false} personal canCancel={false} canDelete onDelete={remove} onCancel={vi.fn()} />);
  expect(screen.queryByRole('button',{name:'cancelButton'})).toBeNull();
  const button=screen.getByRole('button',{name:'deleteButton'});
  fireEvent.click(button);
  await waitFor(()=>expect(m.confirm).toHaveBeenCalledWith('deletePersonalHint','deleteButton','deleteTitle'));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(button);
  await waitFor(()=>expect(remove).toHaveBeenCalledOnce());
});
