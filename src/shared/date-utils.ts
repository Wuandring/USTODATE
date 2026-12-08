const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Converts an ISO timestamp or YYYY-MM-DD date string into a YYYY-MM-DD key
 * in Vietnam local time (UTC+7), avoiding UTC off-by-one shifts near midnight.
 */
export function toVietnamDateKey(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrDate.slice(0, 10);
  }
  const vnTime = new Date(parsed.getTime() + VN_OFFSET_MS);
  const y = vnTime.getUTCFullYear();
  const m = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayVietnamDateKey(now = new Date()): string {
  const vnTime = new Date(now.getTime() + VN_OFFSET_MS);
  const y = vnTime.getUTCFullYear();
  const m = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidCalendarDate(
  year: number,
  month1Based: number,
  day: number,
): boolean {
  if (month1Based < 1 || month1Based > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month1Based - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month1Based - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Formats an ISO timestamp or YYYY-MM-DD string as DD/MM/YYYY in Vietnam time.
 */
export function formatVietnamDateShort(isoOrDate: string): string {
  const key = toVietnamDateKey(isoOrDate);
  const m = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return key;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Formats an ISO timestamp as "HH:mm · DD/MM" in Vietnam time (UTC+7).
 */
export function formatVietnamDateTimeShort(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return formatVietnamDateShort(iso);
  }
  const vnTime = new Date(parsed.getTime() + VN_OFFSET_MS);
  const hh = String(vnTime.getUTCHours()).padStart(2, '0');
  const mm = String(vnTime.getUTCMinutes()).padStart(2, '0');
  const dd = String(vnTime.getUTCDate()).padStart(2, '0');
  const mo = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}
