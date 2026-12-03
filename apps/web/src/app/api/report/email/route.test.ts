// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({getReport:vi.fn(),claimEmailDelivery:vi.fn(),getEmailDelivery:vi.fn(),setEmailDelivery:vi.fn(),sendEmail:vi.fn(),renderPdf:vi.fn()}));
vi.mock('@/lib/report-store',()=>({getReportStore:()=>mocks}));
vi.mock('@/lib/email-provider',()=>({getEmailProvider:()=>mocks}));
vi.mock('../pdf/route',()=>({renderPdf:mocks.renderPdf}));
import { POST } from './route';
import { EmailRejectedError } from '@/lib/email-provider/brevo';
const token='f3ca71d0-238d-4bb0-945f-085189de602d';
const report={token,templateId:'ai-readiness',createdAt:'2026-12-03',answers:{},result:{percentage:60,band:'Progressing',pillarScores:{leadership:3}},lead:{name:'QA',company:'Synthetic',email:'qa@example.com'}};
const request=()=>new NextRequest('http://localhost/api/report/email',{method:'POST',body:JSON.stringify({token,report:{lead:{email:'attacker@example.com'}}})});
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('NEXT_PUBLIC_APP_URL','https://quiz.accelerator-x.ai');mocks.getReport.mockResolvedValue(report);mocks.claimEmailDelivery.mockResolvedValue(true);mocks.setEmailDelivery.mockResolvedValue(undefined);mocks.renderPdf.mockResolvedValue(Buffer.from('PDF'));mocks.sendEmail.mockResolvedValue(undefined);});
describe('report email',()=>{
 it('sends only the stored recipient and records provider acceptance, not receipt',async()=>{
  const res=await POST(request()); expect(await res.json()).toEqual({status:'accepted'});
  expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({to:{name:'QA',email:'qa@example.com'},attachments:[expect.objectContaining({content:'UERG'})]}));
  expect(mocks.setEmailDelivery).toHaveBeenCalledWith(token,expect.objectContaining({status:'accepted'}));
 });
 it('does not duplicate an accepted or in-flight email',async()=>{
  mocks.claimEmailDelivery.mockResolvedValue(false);mocks.getEmailDelivery.mockResolvedValue({status:'sending'});
  expect((await POST(request())).status).toBe(202);expect(mocks.sendEmail).not.toHaveBeenCalled();
 });
 it('marks a definite rejection retryable without claiming sent',async()=>{
  mocks.sendEmail.mockRejectedValue(new EmailRejectedError('rejected'));
  const res=await POST(request());expect(res.status).toBe(503);expect((await res.json()).status).toBe('failed');
 });
 it('keeps a network timeout uncertain to prevent blind retries',async()=>{
  mocks.sendEmail.mockRejectedValue(new TypeError('fetch failed'));
  expect((await (await POST(request())).json()).status).toBe('unknown');
 });
 it('does not send if storage cannot establish a claim',async()=>{
  mocks.claimEmailDelivery.mockRejectedValue(new Error('storage unavailable'));
  expect((await POST(request())).status).toBe(503);expect(mocks.sendEmail).not.toHaveBeenCalled();
 });
 it('records pre-send PDF failures as retryable',async()=>{
  mocks.renderPdf.mockRejectedValue(new Error('PDF unavailable'));
  expect((await (await POST(request())).json()).status).toBe('failed');expect(mocks.sendEmail).not.toHaveBeenCalled();
 });
 it('does not resend if persisting acceptance fails',async()=>{
  mocks.setEmailDelivery.mockRejectedValue(new Error('storage unavailable'));
  expect((await (await POST(request())).json()).status).toBe('unknown');expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
 });
});
