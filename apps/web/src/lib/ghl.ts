/**
 * Legacy GoHighLevel adapter. The report submission flow does not call it.
 * Reference: docs/03-engineering/GHL-INTEGRATION.md
 */

export interface GHLContact {
  email: string;
  name?: string;
  company?: string;
  phone?: string;
  website?: string;
}

export interface GHLContactUpsert {
  contact: GHLContact;
  tags?: string[];
  customFields?: Record<string, string | number | boolean | string[] | null>;
}

export interface GHLWorkflowTrigger {
  contactId: string;
  workflowId?: string;
  event?: string;
}

interface SavedContact {
  id: string;
  email: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseContact(value: unknown): SavedContact {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.trim() ||
      typeof value.email !== 'string' || !value.email.trim()) {
    throw new Error('Invalid GHL contact');
  }
  return { id: value.id, email: value.email };
}

export class GHLClient {
  private readonly baseUrl = process.env.GHL_BASE_URL || 'https://api.msgsndr.com';
  private readonly apiKey = process.env.GHL_API_KEY;

  private async request(endpoint: string, options: RequestInit = {}): Promise<Response> {
    if (!this.apiKey) throw new Error('GHL API key not configured');
    const headers = new Headers({ Authorization: `Bearer ${this.apiKey}` });
    if (typeof options.body === 'string') headers.set('Content-Type', 'application/json');

    const response = await fetch(this.baseUrl + endpoint, { ...options, headers });
    if (!response.ok) throw new Error(`GHL API error: ${response.status}`);
    return response;
  }

  async upsertContact(data: GHLContactUpsert): Promise<{ contact: SavedContact; created: boolean }> {
    const { email, name, company, phone, website } = data.contact;
    const search = await this.request(`/contacts/search?query=${encodeURIComponent(email)}`);
    const result: unknown = await search.json();

    // Only a successful, well-formed search can establish that a contact is new.
    if (!isRecord(result) || !Array.isArray(result.contacts)) {
      throw new Error('Invalid GHL search response');
    }
    const existing = result.contacts.map(parseContact).find((contact) => contact.email === email);
    const payload = existing ? {
      name: name || undefined,
      companyName: company || undefined,
      phone: phone || undefined,
      website: website || undefined,
      tags: data.tags,
      customFields: data.customFields,
    } : {
      email,
      name: name || '',
      companyName: company || '',
      phone: phone || '',
      website: website || '',
      tags: data.tags || [],
      customFields: data.customFields || {},
    };

    const response = await this.request(existing ? `/contacts/${encodeURIComponent(existing.id)}` : '/contacts', {
      method: existing ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    const body: unknown = await response.json();
    const contact = parseContact(isRecord(body) && 'contact' in body ? body.contact : body);
    return { contact, created: !existing };
  }

  async uploadFile(buffer: Buffer, filename: string, mimeType: string): Promise<string> {
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), filename);
    const response = await this.request('/uploads', { method: 'POST', body: formData });
    const result: unknown = await response.json();
    if (!isRecord(result) || typeof result.url !== 'string' || !URL.canParse(result.url) ||
        new URL(result.url).protocol !== 'https:') {
      throw new Error('Invalid GHL upload URL');
    }
    return result.url;
  }

  async triggerWorkflow(contactId: string, workflowId?: string): Promise<void> {
    await this.request('/workflows/trigger', {
      method: 'POST',
      body: JSON.stringify({
        contactId,
        workflowId: workflowId || process.env.GHL_PDF_EMAIL_WORKFLOW_ID,
      }),
    });
  }
}

export const ghlClient = new GHLClient();
