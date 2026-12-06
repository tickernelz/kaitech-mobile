import * as Sharing from 'expo-sharing';
import { bearerHeaders } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import type { Attachment } from '../chat/types';
import { fetchFile, type FileKey } from '../chat/media/download';
import { openPdf } from '../chat/media/viewer';
import { contentUrl, kindOf, type FileItem } from './api';

export function attachmentOf(file: FileItem): Attachment {
  return { id: file.id, name: file.name, mimetype: file.mimetype, size: file.size, voice: false, accessToken: null, checksum: `berkas-${file.id}`, url: null };
}

function keyOf(account: Account, file: FileItem): FileKey {
  return { accountId: account.id, attachmentId: file.id, checksum: `berkas-${file.id}` };
}

export type Opened = 'shown' | 'unsupported';

export async function openFile(account: Account, file: FileItem): Promise<Opened> {
  if (kindOf(file) === 'pdf') {
    openPdf({ accountId: account.id, origin: account.origin, attachment: attachmentOf(file), source: { url: contentUrl(account, file.id), headers: () => bearerHeaders(account) } });
    return 'shown';
  }
  const local = await fetchFile(keyOf(account, file), contentUrl(account, file.id), file.name, await bearerHeaders(account));
  const mimeType = file.mimetype || undefined;
  if (await local.canPreview({ mimeType })) {
    await local.preview({ mimeType, title: file.name });
    return 'shown';
  }
  return 'unsupported';
}

export async function sendFileOut(account: Account, file: FileItem): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const local = await fetchFile(keyOf(account, file), contentUrl(account, file.id), file.name, await bearerHeaders(account));
  await Sharing.shareAsync(local.uri, { mimeType: file.mimetype || undefined, dialogTitle: file.name });
  return true;
}
