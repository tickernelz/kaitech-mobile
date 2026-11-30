import { ChatClient } from '../src/features/chat/api';

const mockRoute = jest.fn();
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('../src/api/odoo', () => ({ route: (...args: unknown[]) => mockRoute(...args), rpc: jest.fn(), bearer: jest.fn(), sessionCookie: jest.fn(), ApiError: class extends Error {} }));
jest.mock('../src/features/chat/chat', () => ({ chatClient: () => null, newKey: () => 'key' }));

describe('posting the bubbles of one send', () => {
  it('sends the mention tokens with the people mentioned, so a client account reaches them too', async () => {
    mockRoute.mockResolvedValue({ bubbles: [{ key: 'b:0', message_id: 70, attachment_ids: [5] }], store_data: {} });
    const client = new ChatClient({ id: 'a', origin: 'https://lab0.test', db: 'lab0' } as never);
    const posted = await client.postBatch({
      batchKey: 'b',
      channelId: 12,
      parentId: 880,
      partnerIds: [42],
      mentionTokens: { '42': 'tok42' },
      files: [{ attachmentId: 5, ownershipToken: 'o5', caption: 'Nota' }, { attachmentId: 6, ownershipToken: 'o6', caption: '' }],
    });
    const [, path, params] = mockRoute.mock.calls[0];
    expect(path).toBe('/kaitech_chat/message/post_batch');
    expect(params).toEqual({
      thread_id: 12,
      batch_key: 'b',
      files: [{ id: 5, access_token: 'o5', caption: 'Nota' }, { id: 6, access_token: 'o6' }],
      parent_id: 880,
      partner_ids: [42],
      partner_ids_mention_token: { '42': 'tok42' },
    });
    expect(posted.bubbles).toEqual([{ messageId: 70, attachmentIds: [5] }]);
  });
});
