export function toLocalDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTodayStr(): string {
  return toLocalDateStr(new Date());
}

export function getLocalTomorrowStr(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return toLocalDateStr(date);
}

export function parseLocalDateStr(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Formats a SQL DATE (`YYYY-MM-DD`) in local calendar or an ISO timestamptz
 * in the user's local timezone as "Wednesday, 25 November 2026".
 */
export function formatFullWeekdayDate(value: string | Date): string {
  let date: Date;
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      date = parseLocalDateStr(value);
    } else {
      date = new Date(value);
    }
  } else {
    date = value;
  }

  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date);
  const day = date.getDate();
  const month = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date);
  const year = date.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
}

export function isTaskOverdue(dueDate: string | null, completedAt: string | null, todayStr: string): boolean {
  return !completedAt && dueDate !== null && dueDate < todayStr;
}
