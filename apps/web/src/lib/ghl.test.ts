// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GHLClient } from './ghl';

const base = 'https://crm.example.test';
const contact = { email: 'test+one@example.test' };
const saved = { id: 'contact-1', ...contact };
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  request.mockReset();
  vi.stubEnv('GHL_API_KEY', 'mock-only');
  vi.stubEnv('GHL_BASE_URL', base);
  vi.stubGlobal('fetch', request);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('legacy GHL adapter (mock transport only)', () => {
  it('creates after a valid search with no match and unwraps the saved contact', async () => {
    request.mockResolvedValueOnce(Response.json({ contacts: [] }))
      .mockResolvedValueOnce(Response.json({ contact: saved }));
    const input = { contact, tags: ['sample'], customFields: { score: 42 } };
    await expect(new GHLClient().upsertContact(input)).resolves.toEqual({ contact: saved, created: true });
    expect(request).toHaveBeenNthCalledWith(1, base + '/contacts/search?query=test%2Bone%40example.test', expect.anything());
    expect(request).toHaveBeenNthCalledWith(2, base + '/contacts', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toMatchObject({
      email: contact.email, customFields: input.customFields, tags: input.tags,
    });
  });

  it('updates only the matching contact, leaving omitted fields untouched', async () => {
    request.mockResolvedValueOnce(Response.json({ contacts: [{ id: 'other', email: 'other@example.test' }, saved] }))
      .mockResolvedValueOnce(Response.json(saved));
    const result = await new GHLClient().upsertContact({ contact: { ...contact, name: 'Example' } });
    expect(result).toEqual({ contact: saved, created: false });
    expect(request).toHaveBeenNthCalledWith(2, base + '/contacts/contact-1',
      expect.objectContaining({ method: 'PUT', body: '{"name":"Example"}' }));
  });

  it.each([null, {}, { contacts: false }, { contacts: [null] }, { contacts: [contact] }, { contacts: [{ id: 'bad' }] }])(
    'never creates a contact on an invalid search response %j', async (invalid) => {
      request.mockResolvedValueOnce(Response.json(invalid));
      await expect(new GHLClient().upsertContact({ contact })).rejects.toThrow(/Invalid GHL/);
      expect(request).toHaveBeenCalledTimes(1);
    },
  );

  it('propagates HTTP failures without exposing provider content or attempting a write', async () => {
    request.mockResolvedValueOnce(new Response('private response', { status: 503 }));
    await expect(new GHLClient().upsertContact({ contact })).rejects.toThrow(/^GHL API error: 503$/);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects a malformed write response', async () => {
    request.mockResolvedValueOnce(Response.json({ contacts: [saved] }))
      .mockResolvedValueOnce(Response.json({ contact: { id: 5 } }));
    await expect(new GHLClient().upsertContact({ contact })).rejects.toThrow(/Invalid GHL/);
  });

  it('requires a valid HTTPS upload URL', async () => {
    const url = 'https://files.example.test/fixture.pdf';
    request.mockResolvedValueOnce(Response.json({ url }))
      .mockResolvedValueOnce(Response.json({ url: 'javascript:void(0)' }));
    const upload = () => new GHLClient().uploadFile(Buffer.from('fixture'), 'fixture.pdf', 'application/pdf');
    await expect(upload()).resolves.toBe(url);
    await expect(upload()).rejects.toThrow(/Invalid GHL/);
  });

  it('accepts a successful workflow response without a JSON body', async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(new GHLClient().triggerWorkflow('contact-1', 'workflow-1')).resolves.toBeUndefined();
  });

  it('does not send requests without credentials', async () => {
    vi.stubEnv('GHL_API_KEY', '');
    await expect(new GHLClient().upsertContact({ contact })).rejects.toThrow(/API key/);
    expect(request).not.toHaveBeenCalled();
  });
});
