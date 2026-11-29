import { dropKept } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { programmes } from './api';

const perProgramme = /^discovery\.(?:panel|findings|counts|conversations)\.(\d+)$/;

export async function readProgrammes(account: Account) {
  const rows = await programmes(account);
  const readable = new Set(rows.map((row) => row.id));
  dropKept(account.id, (path) => {
    const programme = perProgramme.exec(path)?.[1];
    return programme !== undefined && !readable.has(Number(programme));
  });
  return rows;
}
