const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

export function isValidDateString(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function addDaysUTC(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function getWeekdayUTC(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun .. 6 = Sat
}

export function formatReadableDate(dateStr) {
  if (!isValidDateString(dateStr)) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`;
}

export function getTodayInTimeZone(timeZone = "Asia/Kolkata") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function formatDaysLabel(count) {
  return count === 1 ? "1 day" : `${count} days`;
}

export function normalizeCalendarDays(days) {
  if (!Array.isArray(days)) return [];
  const byDate = new Map();
  for (const day of days) {
    if (!day || !isValidDateString(day.date)) continue;
    const count = Number(day.contributionCount) || 0;
    const existing = byDate.get(day.date);
    if (!existing || count > existing.contributionCount) {
      byDate.set(day.date, {
        date: day.date,
        contributionCount: count,
        contributionLevel: day.contributionLevel || "NONE"
      });
    }
  }
  return Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

export function buildCalendarGrid(days) {
  const normalized = normalizeCalendarDays(days);
  if (normalized.length === 0) {
    return { numWeeks: 0, cells: [] };
  }

  const firstDate = normalized[0].date;
  const lastDate = normalized[normalized.length - 1].date;
  const firstWeekday = getWeekdayUTC(firstDate);
  const gridStartDate = addDaysUTC(firstDate, -firstWeekday);
  const [sy, sm, sd] = gridStartDate.split("-").map(Number);
  const gridStartMs = Date.UTC(sy, sm - 1, sd);

  const byDate = new Map(normalized.map((d) => [d.date, d]));
  const cells = [];
  let maxWeek = 0;
  let cursor = firstDate;

  while (cursor <= lastDate) {
    const existing = byDate.get(cursor);
    const [y, m, d] = cursor.split("-").map(Number);
    const diffDays = Math.round(
      (Date.UTC(y, m - 1, d) - gridStartMs) / 86400000
    );
    const weekIndex = Math.floor(diffDays / 7);
    const weekday = getWeekdayUTC(cursor);
    if (weekIndex > maxWeek) maxWeek = weekIndex;

    cells.push({
      date: cursor,
      contributionCount: existing ? existing.contributionCount : 0,
      contributionLevel: existing ? existing.contributionLevel : "NONE",
      weekIndex,
      weekday
    });

    cursor = addDaysUTC(cursor, 1);
  }

  return {
    numWeeks: maxWeek + 1,
    cells
  };
}

export function computeStreaks(days, options = {}) {
  const timeZone = options.timeZone || "Asia/Kolkata";
  const todayStr =
    options.today && isValidDateString(options.today)
      ? options.today
      : getTodayInTimeZone(timeZone);

  const normalized = normalizeCalendarDays(days);
  if (normalized.length === 0) {
    return {
      asOfDate: todayStr,
      currentStreak: 0,
      currentStreakStart: null,
      currentStreakEnd: null,
      longestStreak: 0,
      longestStreakStart: null,
      longestStreakEnd: null
    };
  }

  let longestStreak = 0;
  let longestStreakStart = null;
  let longestStreakEnd = null;

  let runLength = 0;
  let runStart = null;
  let prevActiveDate = null;

  for (const day of normalized) {
    if (day.contributionCount > 0) {
      if (prevActiveDate && addDaysUTC(prevActiveDate, 1) === day.date) {
        runLength += 1;
      } else {
        runLength = 1;
        runStart = day.date;
      }
      prevActiveDate = day.date;

      if (runLength >= longestStreak) {
        longestStreak = runLength;
        longestStreakStart = runStart;
        longestStreakEnd = day.date;
      }
    } else {
      runLength = 0;
      runStart = null;
      prevActiveDate = null;
    }
  }

  const yesterdayStr = addDaysUTC(todayStr, -1);
  const activeMap = new Map(
    normalized
      .filter((d) => d.contributionCount > 0 && d.date <= todayStr)
      .map((d) => [d.date, d])
  );

  let anchor = null;
  if (activeMap.has(todayStr)) {
    anchor = todayStr;
  } else if (activeMap.has(yesterdayStr)) {
    anchor = yesterdayStr;
  }

  let currentStreak = 0;
  let currentStreakStart = null;
  let currentStreakEnd = null;

  if (anchor) {
    currentStreakEnd = anchor;
    let cursor = anchor;
    while (activeMap.has(cursor)) {
      currentStreak += 1;
      currentStreakStart = cursor;
      cursor = addDaysUTC(cursor, -1);
    }
  }

  return {
    asOfDate: todayStr,
    currentStreak,
    currentStreakStart,
    currentStreakEnd,
    longestStreak,
    longestStreakStart,
    longestStreakEnd
  };
}
