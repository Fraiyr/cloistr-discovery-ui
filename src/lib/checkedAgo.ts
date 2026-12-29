/**
 * "checked 12 min ago" from a relay's last_checked time (spec R22).
 * Empty or unreadable times give '' so the card shows nothing rather than
 * a wrong age.
 */
export function checkedAgo(lastChecked: string | undefined, now: number = Date.now()): string {
  if (!lastChecked) return '';
  const at = Date.parse(lastChecked);
  if (Number.isNaN(at)) return '';
  const min = Math.floor(Math.max(0, now - at) / 60_000);
  if (min < 1) return 'checked just now';
  if (min < 60) return `checked ${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `checked ${h} h ago`;
  return `checked ${Math.floor(h / 24)} days ago`;
}
