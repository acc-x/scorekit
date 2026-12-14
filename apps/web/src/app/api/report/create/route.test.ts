// @vitest-environment node
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const store=vi.hoisted(()=>({createReport:vi.fn(),getReport:vi.fn()}));
vi.mock('@/lib/report-store',()=>({getReportStore:()=>store}));
import {POST} from './route';
import {questions} from '@/lib/questions';
const answers=Object.fromEntries(questions.filter(q=>q.category==='diagnostic').map(q=>[q.id,3]));
const payload={submissionId:'f3ca71d0-238d-4bb0-945f-085189de602d',templateId:'ai-readiness',answers,result:{percentage:100},lead:{email:'qa@example.com',name:'QA',company:'Synthetic',role:'QA',website:'https://example.com'}};
const request=(body:unknown=payload)=>new NextRequest('http://localhost/api/report/create',{method:'POST',body:JSON.stringify(body)});
beforeEach(()=>{vi.resetAllMocks();store.createReport.mockResolvedValue({token:payload.submissionId});store.getReport.mockResolvedValue({...payload,token:payload.submissionId});});
describe('report creation',()=>{
 it('recalculates 24 answers at 3/5 as 72/120 and 60%, independent of browser scores',async()=>{
  expect((await POST(request())).status).toBe(200);
  expect(store.createReport).toHaveBeenCalledWith(expect.objectContaining({templateVersion:'1.0.0',result:{total:72,max:120,percentage:60,band:'Progressing',pillarScores:{leadership:3,data:3,people:3,process:3,culture:3}}}));
 });
 it('rejects a stale client edition before scoring or writing', async () => {
  expect((await POST(request({...payload, templateVersion:'0.9.0'}))).status).toBe(409);
  expect(store.createReport).not.toHaveBeenCalled();
 });
 it.each([0,false,""])("rejects a non-UUID retry reference %s",async(submissionId)=>{
  expect((await POST(request({...payload,submissionId}))).status).toBe(400);expect(store.createReport).not.toHaveBeenCalled();
 });
 it('rejects missing scored answers before storage',async()=>{
  expect((await POST(request({...payload,answers:{}}))).status).toBe(400);expect(store.createReport).not.toHaveBeenCalled();
 });
 it('does not claim success after a partial write whose readback is absent',async()=>{
  store.getReport.mockResolvedValue(null);expect((await POST(request())).status).toBe(503);
 });
 it('does not expose dependency details on storage failures',async()=>{
  store.createReport.mockRejectedValue(new Error('secret endpoint'));
  const res=await POST(request());expect(res.status).toBe(503);expect(await res.text()).not.toContain('secret endpoint');
 });
});
