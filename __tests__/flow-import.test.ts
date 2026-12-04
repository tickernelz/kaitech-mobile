import { importProblem, importType, documentsOf, importBytes } from '../src/features/flow/import';

const pick = (patch: Partial<{ uri: string; name: string; mimetype: string; size: number }> = {}) => ({ uri: 'file://a.pdf', name: 'a.pdf', mimetype: 'application/pdf', size: 1024, ...patch });

describe('flow import rules', () => {
  it('accepts the four document types and normalises image/jpg', () => {
    expect(importType('application/pdf')).toBe('application/pdf');
    expect(importType('image/jpg')).toBe('image/jpeg');
    expect(importType('image/webp; charset=binary')).toBe('image/webp');
    expect(importType('text/plain')).toBeNull();
  });

  it('refuses empty, too many, wrong type and oversized selections', () => {
    expect(importProblem([])).toBe('empty');
    expect(importProblem(Array.from({ length: 11 }, (_, index) => pick({ uri: `file://${index}.pdf` })))).toBe('count');
    expect(importProblem([pick({ mimetype: 'text/plain' })])).toBe('type');
    expect(importProblem([pick({ size: importBytes + 1 })])).toBe('size');
    expect(importProblem([pick(), pick({ uri: 'file://b.png', name: 'b.png', mimetype: 'image/png' })])).toBeNull();
  });

  it('builds the contract document list from the picks and their base64', async () => {
    const documents = await documentsOf([pick(), pick({ uri: 'file://b.jpg', name: 'b.jpg', mimetype: 'image/jpg' })], async (uri) => (uri.endsWith('b.jpg') ? 'QUJD' : 'REVG'));
    expect(documents).toEqual([
      { name: 'a.pdf', mimetype: 'application/pdf', data: 'REVG' },
      { name: 'b.jpg', mimetype: 'image/jpeg', data: 'QUJD' },
    ]);
  });
});
