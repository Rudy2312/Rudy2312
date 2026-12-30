import test from "node:test";
import assert from "node:assert/strict";
import {
  addDaysUTC,
  buildCalendarGrid,
  computeStreaks,
  formatDaysLabel,
  formatReadableDate,
  getWeekdayUTC
} from "../profile/streaks.mjs";

function makeDays(entries) {
  return entries.map(([date, contributionCount]) => ({
    date,
    contributionCount
  }));
}

test("1. Consecutive contributions across multiple days", () => {
  const days = makeDays([
    ["2026-12-20", 1],
    ["2026-12-21", 3],
    ["2026-12-22", 2]
  ]);
  const res = computeStreaks(days, { today: "2026-12-22" });
  assert.equal(res.longestStreak, 3);
  assert.equal(res.longestStreakStart, "2026-12-20");
  assert.equal(res.longestStreakEnd, "2026-12-22");
});

test("2. Contributions crossing a week boundary", () => {
  const days = makeDays([
    ["2026-12-25", 1], // Fri
    ["2026-12-26", 2], // Sat
    ["2026-12-27", 3], // Sun
    ["2026-12-28", 1]  // Mon
  ]);
  const res = computeStreaks(days, { today: "2026-12-28" });
  assert.equal(res.longestStreak, 4);
  assert.equal(res.currentStreak, 4);
});

test("3. Contributions crossing a month boundary", () => {
  const days = makeDays([
    ["2026-11-29", 2],
    ["2026-11-30", 1],
    ["2026-12-01", 4],
    ["2026-12-02", 2]
  ]);
  const res = computeStreaks(days, { today: "2026-12-02" });
  assert.equal(res.longestStreak, 4);
  assert.equal(res.longestStreakStart, "2026-11-29");
  assert.equal(res.longestStreakEnd, "2026-12-02");
});

test("4. Contributions crossing a year boundary", () => {
  const days = makeDays([
    ["2025-12-30", 1],
    ["2025-12-31", 2],
    ["2026-01-01", 3],
    ["2026-01-02", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-01-02" });
  assert.equal(res.longestStreak, 4);
  assert.equal(res.longestStreakStart, "2025-12-30");
  assert.equal(res.longestStreakEnd, "2026-01-02");
});

test("5. Today's contribution", () => {
  const days = makeDays([
    ["2026-12-29", 2],
    ["2026-12-30", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.currentStreakEnd, "2026-12-30");
});

test("6. Yesterday's contribution when today is empty", () => {
  const days = makeDays([
    ["2026-12-28", 2],
    ["2026-12-29", 1],
    ["2026-12-30", 0]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.currentStreakStart, "2026-12-28");
  assert.equal(res.currentStreakEnd, "2026-12-29");
});

test("7. Expired current streak", () => {
  const days = makeDays([
    ["2026-12-27", 5],
    ["2026-12-28", 3],
    ["2026-12-29", 0],
    ["2026-12-30", 0]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 0);
  assert.equal(res.currentStreakStart, null);
  assert.equal(res.currentStreakEnd, null);
});

test("8. Missing date between contributions breaks streak", () => {
  const days = makeDays([
    ["2026-12-27", 2],
    ["2026-12-29", 2],
    ["2026-12-30", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.longestStreak, 2);
});

test("9. Explicit zero-contribution day breaks streak", () => {
  const days = makeDays([
    ["2026-12-27", 2],
    ["2026-12-28", 0],
    ["2026-12-29", 2],
    ["2026-12-30", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.longestStreak, 2);
});

test("10. Unsorted calendar data", () => {
  const days = makeDays([
    ["2026-12-30", 1],
    ["2026-12-28", 1],
    ["2026-12-29", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 3);
  assert.equal(res.longestStreak, 3);
});

test("11. Duplicate calendar dates", () => {
  const days = makeDays([
    ["2026-12-29", 0],
    ["2026-12-29", 3],
    ["2026-12-30", 2]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.longestStreak, 2);
});

test("12. Invalid date strings are ignored", () => {
  const days = makeDays([
    ["invalid-date", 5],
    ["2026-02-30", 5],
    ["2026-12-29", 1],
    ["2026-12-30", 2]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.longestStreak, 2);
  assert.equal(res.longestStreakStart, "2026-12-29");
  assert.equal(res.longestStreakEnd, "2026-12-30");
});

test("13. One-day longest streak", () => {
  const days = makeDays([["2026-12-30", 1]]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 1);
  assert.equal(res.longestStreak, 1);
});

test("14. Multiple streaks with different lengths", () => {
  const days = makeDays([
    ["2026-12-01", 1],
    ["2026-12-02", 1],
    ["2026-12-10", 1],
    ["2026-12-11", 1],
    ["2026-12-12", 1],
    ["2026-12-13", 1],
    ["2026-12-29", 1],
    ["2026-12-30", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.longestStreak, 4);
  assert.equal(res.longestStreakStart, "2026-12-10");
  assert.equal(res.longestStreakEnd, "2026-12-13");
  assert.equal(res.currentStreak, 2);
});

test("15. Empty calendar data", () => {
  const res = computeStreaks([], { today: "2026-12-30" });
  assert.equal(res.currentStreak, 0);
  assert.equal(res.longestStreak, 0);
  assert.equal(res.currentStreakStart, null);
  assert.equal(res.longestStreakStart, null);
});

test("16. Correct inclusive start and end dates and readable formatting", () => {
  assert.equal(formatReadableDate("2026-12-02"), "02 Dec 2026");
  assert.equal(formatReadableDate("2026-01-05"), "05 Jan 2026");
});

test("17. Correct singular/plural day labels", () => {
  assert.equal(formatDaysLabel(0), "0 days");
  assert.equal(formatDaysLabel(1), "1 day");
  assert.equal(formatDaysLabel(2), "2 days");
});

test("18. 53-week contribution calendar", () => {
  const days = [];
  for (let i = 0; i < 370; i++) {
    days.push({
      date: addDaysUTC("2025-12-25", i),
      contributionCount: i % 3 === 0 ? 1 : 0
    });
  }
  const grid = buildCalendarGrid(days);
  assert.ok(grid.numWeeks >= 53);
  assert.equal(grid.cells.length, 370);
});

test("19. Proper weekday alignment (Sunday = 0 .. Saturday = 6)", () => {
  // 2026-12-27 is Sunday, 2026-12-30 is Wednesday
  assert.equal(getWeekdayUTC("2026-12-27"), 0);
  assert.equal(getWeekdayUTC("2026-12-30"), 3);
  const grid = buildCalendarGrid(
    makeDays([
      ["2026-12-27", 1],
      ["2026-12-30", 2]
    ])
  );
  assert.equal(grid.cells[0].weekday, 0);
  const wed = grid.cells.find((c) => c.date === "2026-12-30");
  assert.equal(wed.weekday, 3);
  assert.equal(grid.cells[0].weekIndex, 0);
  assert.equal(wed.weekIndex, 0);
});

test("20. No future dates counted towards current streak", () => {
  const days = makeDays([
    ["2026-12-29", 1],
    ["2026-12-30", 2],
    ["2026-12-31", 5] // future relative to today=2026-12-30
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.currentStreakEnd, "2026-12-30");
});
