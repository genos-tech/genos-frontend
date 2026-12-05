/**
 * A message unread count as drawn. The server counts at most 100 per chat (MIP-2729), so 100 or
 * more reads "99+", for one chat and for any total that contains such a chat.
 */
export const formatUnread = (count: number): string => (count > 99 ? "99+" : String(count));
