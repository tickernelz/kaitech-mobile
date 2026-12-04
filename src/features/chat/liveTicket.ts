import { useCallback, useEffect, useState } from 'react';
import { useChat } from './chat';
import { onTicketNotice, readTicket, type Ticket } from './tickets';

export function useLiveTicket(initial: Ticket) {
  const accountId = useChat((state) => state.accountId);
  const [held, setHeld] = useState<{ from: Ticket; ticket: Ticket; gone: boolean }>({ from: initial, ticket: initial, gone: false });
  if (held.from !== initial) setHeld({ from: initial, ticket: initial, gone: false });
  const ticket = held.from === initial ? held.ticket : initial;
  const gone = held.from === initial && held.gone;
  const setTicket = useCallback((next: Ticket) => setHeld((current) => ({ ...current, ticket: next })), []);
  const markGone = useCallback(() => setHeld((current) => ({ ...current, gone: true })), []);
  const refresh = useCallback(async () => {
    const reading = await readTicket(accountId, initial.id);
    if (reading && 'gone' in reading) markGone();
    else if (reading) setTicket(reading.ticket);
  }, [accountId, initial.id, setTicket, markGone]);
  useEffect(() => onTicketNotice((notice) => (notice.ticketId === initial.id ? void refresh() : undefined)), [initial.id, refresh]);
  return { ticket, gone, setTicket, markGone, refresh };
}
