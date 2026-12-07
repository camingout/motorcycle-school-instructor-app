/** Stable Google Calendar event ID for one local lesson-sync row.
 * Google accepts lowercase base32hex characters (0-9, a-v) for event IDs.
 */
export function googleCalendarEventId(syncId: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(syncId)) {
    throw new Error("Invalid lesson calendar sync ID");
  }
  const normalized = syncId.toLowerCase().replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/.test(normalized)) {
    throw new Error("Invalid lesson calendar sync ID");
  }
  return `ip${normalized}`;
}
