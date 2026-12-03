import { beforeEach, describe, expect, it, vi } from 'vitest';
const redis = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), eval: vi.fn() }));
vi.mock('@upstash/redis', () => ({ Redis: class { constructor() { return redis; } } }));
import { createUpstashReportStore } from './upstash';
import type { CreateReportInput } from './types';
const input: CreateReportInput = { submissionId: 'f3ca71d0-238d-4bb0-945f-085189de602d', templateId: 'ai-readiness', answers: {}, result: {total:0,max:0,percentage:0,band:'Starting',pillarScores:{}}, lead:{name:'QA',email:'qa@example.com',company:'Synthetic',role:'QA',website:'https://example.com'} };
beforeEach(() => vi.clearAllMocks());
describe('persistent creation', () => {
  it('uses an atomic create-only write under the same retry token', async () => {
    redis.set.mockResolvedValue('OK');
    await expect(createUpstashReportStore().createReport(input)).resolves.toEqual({token:input.submissionId});
    expect(redis.set).toHaveBeenCalledWith(`scorekit:report:${input.submissionId}`, expect.any(String), {ex:31536000,nx:true});
  });
  it('recovers an already committed write without replacing its contents', async () => {
    redis.set.mockResolvedValue(null);
    redis.get.mockResolvedValue({...input,token:input.submissionId,createdAt:'2026-12-03'});
    await expect(createUpstashReportStore().createReport(input)).resolves.toEqual({token:input.submissionId});
  });
  it('rejects reuse of a token with different data', async () => {
    redis.set.mockResolvedValue(null);
    redis.get.mockResolvedValue({...input,lead:{...input.lead,email:'someone@example.com'}});
    await expect(createUpstashReportStore().createReport(input)).rejects.toThrow('different submission');
  });
});
