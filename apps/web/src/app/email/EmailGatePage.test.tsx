import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { EmailGatePage } from './EmailGatePage';
const push=vi.hoisted(()=>vi.fn());
const posthogMock=vi.hoisted(()=>({init:vi.fn(),capture:vi.fn()}));
vi.mock('posthog-js',()=>({default:posthogMock}));
vi.mock('next/navigation',()=>({useRouter:()=>({push})}));
const fetchMock=vi.fn();
const props={heading:'Your report',subheading:'Details',ctaText:'Create report',templateId:'ai-readiness',privacyPolicyUrl:'https://example.com/privacy'};
async function submit(){
 fireEvent.change(screen.getByLabelText(/Your name/),{target:{value:'QA'}});
 fireEvent.change(screen.getByLabelText(/Work email/),{target:{value:'qa@example.com'}});
 fireEvent.change(screen.getByLabelText(/Company \*/ ),{target:{value:'Synthetic'}});
 fireEvent.change(screen.getByLabelText(/Role/),{target:{value:'QA'}});
 fireEvent.change(screen.getByLabelText(/Company website/),{target:{value:'example.com'}});
 fireEvent.click(screen.getByRole('checkbox'));
 fireEvent.submit(screen.getByRole('button',{name:'Create report'}).closest('form')!);
}
beforeEach(()=>{cleanup();vi.clearAllMocks();sessionStorage.clear();sessionStorage.setItem('scorekit_result',JSON.stringify({percentage:60}));sessionStorage.setItem('scorekit_answers','{}');vi.stubGlobal('fetch',fetchMock);vi.stubEnv('NEXT_PUBLIC_WEBHOOK_URL','https://n8n.heyandycarroll.com/webhook/retired');vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_KEY','phc_test');});
describe('email gate recovery',()=>{
 it('keeps the same submission reference after an uncertain creation failure and never emails',async()=>{
  fetchMock.mockResolvedValue({ok:false,text:async()=> 'Unavailable'});render(<EmailGatePage {...props}/>);await submit();
  await screen.findByRole('alert');const first=JSON.parse(fetchMock.mock.calls[0][1].body).submissionId;
  fireEvent.submit(screen.getByRole('button',{name:'Create report'}).closest('form')!);
  await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(2));expect(JSON.parse(fetchMock.mock.calls[1][1].body).submissionId).toBe(first);expect(push).not.toHaveBeenCalled();expect(posthogMock.capture).not.toHaveBeenCalled();
 });
 it('opens the stored report even when email returns 503, without posting to the retired receiver',async()=>{
  fetchMock.mockResolvedValueOnce({ok:true,json:async()=>({token:'qa-token',report:{token:'qa-token'}})}).mockResolvedValueOnce({ok:false,status:503});
  render(<EmailGatePage {...props}/>);await submit();await waitFor(()=>expect(push).toHaveBeenCalledWith('/report/qa-token'));
  expect(fetchMock.mock.calls.map(c=>c[0])).toEqual(['/api/report/create','/api/report/email']);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({token:'qa-token'});
  expect(posthogMock.capture).toHaveBeenCalledWith('quiz_completed',expect.objectContaining({template_id:'ai-readiness'}));
 });
});
