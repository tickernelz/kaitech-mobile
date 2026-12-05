const mockRpc = jest.fn();
jest.mock('../src/api/odoo', () => ({ rpc: (...args: unknown[]) => mockRpc(...args) }));

const { documentIdOf, documentTitle, documentUrl, findDocuments, saveAsDocument } = require('../src/features/reader/documents') as typeof import('../src/features/reader/documents');

describe('saving a chat message to a programme document', () => {
  it('names the document after its author and first line, cut at 60 characters', () => {
    expect(documentTitle('Sari', '\n  Stock in warehouse A is still 12 short\nsecond line')).toBe('Sari: Stock in warehouse A is still 12 short');
    expect(documentTitle('', 'x'.repeat(80))).toBe(`${'x'.repeat(60)}…`);
  });

  it('creates one document of the programme holding the whole text and when it was said', async () => {
    mockRpc.mockResolvedValueOnce([41]);
    const account = { id: 'u1_a' } as Parameters<typeof saveAsDocument>[0];
    const id = await saveAsDocument(account, 7, { author: 'Sari', text: 'Stock is short\nrecount today', at: Date.UTC(2026, 11, 5, 4, 30) });
    expect(id).toBe(41);
    expect(mockRpc).toHaveBeenCalledWith(account, 'ck.source.text', 'create', [
      [{ engagement_id: 7, kind: 'document', name: 'Sari: Stock is short', body: 'Stock is short\nrecount today', occurred_at: '2026-12-05 04:30:00' }],
    ]);
  });
});

describe('pasting a document into a chat', () => {
  it('finds readable documents of every programme by name, newest first, and links each to its record', async () => {
    mockRpc.mockResolvedValueOnce({ records: [{ id: 9, name: 'Stock policy', engagement_id: { id: 3, display_name: 'Gudang Contoh' } }] });
    const account = { id: 'u1_a' } as Parameters<typeof findDocuments>[0];
    expect(await findDocuments(account, ' stock ')).toEqual([{ id: 9, name: 'Stock policy', programme: 'Gudang Contoh' }]);
    expect(mockRpc).toHaveBeenLastCalledWith(account, 'ck.source.text', 'web_search_read', [], expect.objectContaining({
      domain: [['kind', '=', 'document'], ['final_state', '!=', 'withdrawn'], ['name', 'ilike', 'stock']],
      order: 'write_date desc, id desc',
    }));
    expect(documentUrl('https://a.test', 9)).toBe('https://a.test/odoo/ck.source.text/9');
  });

  it('opens a pasted document link of the signed-in server in the app, and nothing else', () => {
    expect(documentIdOf('https://a.test/odoo/ck.source.text/9', 'https://a.test')).toBe(9);
    expect(documentIdOf('https://a.test/odoo/ck.source.text/9?debug=1', 'https://a.test')).toBe(9);
    expect(documentIdOf('https://b.test/odoo/ck.source.text/9', 'https://a.test')).toBeNull();
    expect(documentIdOf('https://a.test/odoo/ck.source.text/9x', 'https://a.test')).toBeNull();
    expect(documentIdOf('https://a.test/odoo/res.partner/9', 'https://a.test')).toBeNull();
    expect(documentIdOf('https://a.test/odoo/ck.source.text/9', '')).toBeNull();
  });
});
