/** Date and text formatting shared by the pages. */

const ABSOLUTE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatAbsolute(value: Date | string): string {
  return ABSOLUTE.format(toDate(value));
}

/**
 * Coarse relative time ("3 days ago"). Rendered on the server, so it is accurate
 * as of the request rather than ticking — good enough for a vault listing, and it
 * avoids a hydration mismatch between server and client clocks.
 */
export function formatRelative(value: Date | string, now: Date = new Date()): string {
  const seconds = Math.round((now.getTime() - toDate(value).getTime()) / 1000);

  if (seconds < 45) return "just now";
  if (seconds < 90) return "a minute ago";

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minutes ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "an hour ago" : `${hours} hours ago`;

  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? "yesterday" : `${days} days ago`;

  const months = Math.round(days / 30);
  if (months < 12) return months === 1 ? "a month ago" : `${months} months ago`;

  const years = Math.round(months / 12);
  return years === 1 ? "a year ago" : `${years} years ago`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}
