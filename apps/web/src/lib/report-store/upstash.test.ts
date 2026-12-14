import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const redis = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), eval: vi.fn() }));
vi.mock('@upstash/redis', () => ({ Redis: class { constructor() { return redis; } } }));
import { createUpstashReportStore } from './upstash';
import type { CreateReportInput } from './types';
const input: CreateReportInput = { submissionId: 'f3ca71d0-238d-4bb0-945f-085189de602d', templateId: 'ai-readiness', templateVersion: '1.0.0', answers: {}, result: {total:72,max:120,percentage:60,band:'Progressing',pillarScores:{leadership:3}}, lead:{name:'QA',email:'qa@example.com',company:'Synthetic',role:'QA',website:'https://example.com'} };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://store.invalid");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "synthetic");
});
afterEach(() => { vi.unstubAllEnvs(); });
describe('persistent creation', () => {
  it('uses an atomic create-only write under the same retry token', async () => {
    redis.set.mockResolvedValue('OK');
    await expect(createUpstashReportStore().createReport(input)).resolves.toEqual({token:input.submissionId});
    expect(JSON.parse(redis.set.mock.calls[0][1]).templateVersion).toBe(input.templateVersion);
    expect(redis.set).toHaveBeenCalledWith(`scorekit:report:${input.submissionId}`, expect.any(String), {ex:31536000,nx:true});
  });
  it('recovers an already committed write without replacing its contents', async () => {
    redis.set.mockResolvedValue(null);
    redis.get.mockResolvedValue({...input,token:input.submissionId,createdAt:'2026-12-03'});
    await expect(createUpstashReportStore().createReport(input)).resolves.toEqual({token:input.submissionId});
  });
  it('allows a legacy retry only under the original version and never backfills it', async () => {
    redis.set.mockResolvedValue(null);
    redis.get.mockResolvedValue({...input,createdAt:'2026-12-08T10:00:00.000Z',templateVersion:undefined,token:input.submissionId});
    const store = createUpstashReportStore();
    await expect(store.createReport(input)).resolves.toEqual({token:input.submissionId});
    await expect(store.createReport({...input, templateVersion:"2.0.0"})).rejects.toThrow("different submission");
    expect(redis.set).toHaveBeenCalledTimes(2);
    for (const call of redis.set.mock.calls) expect(call[2]).toMatchObject({nx:true});
  });
  it('does not relabel a pre-revision record on retry', async () => {
    redis.set.mockResolvedValue(null);
    redis.get.mockResolvedValue({...input,createdAt:'2026-03-20T10:00:00.000Z',templateVersion:undefined,token:input.submissionId});
    await expect(createUpstashReportStore().createReport(input)).rejects.toThrow('different submission');
    expect(redis.set).toHaveBeenCalledTimes(1);
    expect(redis.set.mock.calls[0][2]).toMatchObject({nx:true});
  });
  it('rejects reuse of a token with different data', async () => {
    redis.set.mockResolvedValue(null);
    redis.get.mockResolvedValue({...input,lead:{...input.lead,email:'someone@example.com'}});
    await expect(createUpstashReportStore().createReport(input)).rejects.toThrow('different submission');
  });
});
