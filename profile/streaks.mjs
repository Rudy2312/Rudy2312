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

export function getTodayInTimeZone(timeZone = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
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

export function computeStreaks(days, options = {}) {
  const timeZone = options.timeZone || "Asia/Kolkata";
  const todayStr =
    options.today && isValidDateString(options.today)
      ? options.today
      : getTodayInTimeZone(timeZone);

  const normalized = normalizeCalendarDays(days);
  if (normalized.length === 0) {
    return {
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
    currentStreak,
    currentStreakStart,
    currentStreakEnd,
    longestStreak,
    longestStreakStart,
    longestStreakEnd
  };
}
