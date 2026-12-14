import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { EmailGatePage } from './EmailGatePage';
const push=vi.hoisted(()=>vi.fn());
const posthogMock=vi.hoisted(()=>({init:vi.fn(),capture:vi.fn()}));
vi.mock('posthog-js',()=>({default:posthogMock}));
vi.mock('next/navigation',()=>({useRouter:()=>({push})}));
const fetchMock=vi.fn();
const props={heading:'Your report',subheading:'Details',ctaText:'Create report',templateId:'ai-readiness',templateVersion:'1.0.0',privacyPolicyUrl:'https://example.com/privacy'};
async function submit(){
 fireEvent.change(screen.getByLabelText(/Your name/),{target:{value:'QA'}});
 fireEvent.change(screen.getByLabelText(/Work email/),{target:{value:'qa@example.com'}});
 fireEvent.change(screen.getByLabelText(/Company \*/ ),{target:{value:'Synthetic'}});
 fireEvent.change(screen.getByLabelText(/Role/),{target:{value:'QA'}});
 fireEvent.change(screen.getByLabelText(/Company website/),{target:{value:'example.com'}});
 fireEvent.click(screen.getByRole('checkbox'));
 await act(async () => { fireEvent.submit(screen.getByRole('button',{name:'Create report'}).closest('form')!); });
}
beforeEach(()=>{cleanup();vi.clearAllMocks();fetchMock.mockReset();sessionStorage.clear();sessionStorage.setItem('scorekit_result',JSON.stringify({templateId:'ai-readiness', templateVersion:'1.0.0',result:{percentage:60}}));sessionStorage.setItem('scorekit_answers','{}');vi.stubGlobal('fetch',fetchMock);vi.stubEnv('NEXT_PUBLIC_WEBHOOK_URL','https://n8n.heyandycarroll.com/webhook/retired');vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_KEY','phc_test');});
describe('email gate recovery',()=>{
 it('keeps the same submission reference after an uncertain creation failure and never emails',async()=>{
  fetchMock.mockResolvedValue({ok:false,status:503,text:async()=> 'Unavailable'});render(<EmailGatePage {...props}/>);await submit();
  await screen.findByRole('alert');const first=JSON.parse(fetchMock.mock.calls[0][1].body).submissionId;
  await act(async () => { fireEvent.submit(screen.getByRole('button',{name:'Create report'}).closest('form')!); });
  await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(2));expect(JSON.parse(fetchMock.mock.calls[1][1].body).submissionId).toBe(first);expect(push).not.toHaveBeenCalled();expect(posthogMock.capture).not.toHaveBeenCalled();
 });
 it('opens the stored report even when email returns 503, without posting to the retired receiver',async()=>{
  fetchMock.mockResolvedValueOnce({ok:true,json:async()=>({token:'qa-token',report:{token:'qa-token', answers: {}, result: {percentage: 60, band: "Progressing", pillarScores: {}} }})}).mockResolvedValueOnce({ok:false,status:503});
  render(<EmailGatePage {...props}/>);await submit();await waitFor(()=>expect(push).toHaveBeenCalledWith('/report/qa-token'));
  expect(fetchMock.mock.calls.map(c=>c[0])).toEqual(['/api/report/create','/api/report/email']);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({token:'qa-token'});
  expect(posthogMock.capture).toHaveBeenCalledWith('quiz_completed',expect.objectContaining({template_id:'ai-readiness'}));
 });
});

it("distinguishes a missing route from a storage outage and keeps the submission", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/quiz/aireadiness/");
  try {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404 });
    render(<EmailGatePage {...props} />);
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("could not find the report service");
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/POST \/quiz\/aireadiness\/api\/report\/create.*404.*NEXT_PUBLIC_BASE_PATH/));
    expect(sessionStorage.getItem("scorekit_submission")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
    vi.unstubAllEnvs();
  }
});

it("keeps nested API and public report URLs separate from Next navigation", async () => {
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/quiz/aireadiness/");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.org/quiz/aireadiness/");
  vi.stubEnv("NEXT_PUBLIC_WEBHOOK_URL", "https://receiver.example.org/submit");
  try {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ token: "qa-token", report: { token: "qa-token", result: {percentage: 54, band: "Emerging", pillarScores: {culture: 2.3}}, answers: {test: 3} } }) })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true });
    render(<EmailGatePage {...props} />);
    await submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/report/qa-token"));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/quiz/aireadiness/api/report/create",
      "https://receiver.example.org/submit",
      "/quiz/aireadiness/api/report/email",
    ]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).templateVersion).toBe("1.0.0");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      overall_score: 54, overall_band: "Emerging", answers: {test: 3}, pillar_scores: {culture: 2.3}
    });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).report_url).toBe("https://example.org/quiz/aireadiness/report/qa-token");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("opens the report without awaiting a stalled email request", async () => {
  const token = crypto.randomUUID();
  let settle!: (response: Response) => void;
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ token, report: { token , answers: {}, result: {percentage: 60, band: "Progressing", pillarScores: {}} } }) })
    .mockReturnValueOnce(new Promise<Response>((resolve) => { settle = resolve; }));
  render(<EmailGatePage {...props} />);
  await submit();
  await waitFor(() => expect(push).toHaveBeenCalledWith(`/report/${token}`));
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/report/create", "/api/report/email"]);
  expect(fetchMock.mock.calls[1][1].keepalive).toBe(true);
  cleanup();
  expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(false);
  settle(Response.json({ status: "accepted" }));
});

it("refuses a stale edition before collecting contact information", async () => {
  render(<EmailGatePage {...props} templateVersion="2.0.0" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("assessment has changed");
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Start again" }));
  expect(push).toHaveBeenCalledWith("/quiz");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("does not forward or email a stale capture after a rolling deployment", async () => {
  fetchMock.mockResolvedValueOnce({ ok: false, status: 409 });
  render(<EmailGatePage {...props} />);
  await submit();
  expect(await screen.findByRole("alert")).toHaveTextContent("assessment has changed");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
