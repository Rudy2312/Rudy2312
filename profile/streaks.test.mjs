import test from "node:test";
import assert from "node:assert/strict";
import { computeStreaks, formatDaysLabel } from "./streaks.mjs";

function makeDays(entries) {
  return entries.map(([date, contributionCount]) => ({
    date,
    contributionCount
  }));
}

test("1. Normal consecutive streak", () => {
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

test("2. Longest streak spanning multiple weeks", () => {
  const days = [];
  for (let i = 1; i <= 16; i++) {
    days.push({
      date: `2026-11-${String(i).padStart(2, "0")}`,
      contributionCount: 2
    });
  }
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.longestStreak, 16);
  assert.equal(res.longestStreakStart, "2026-11-01");
  assert.equal(res.longestStreakEnd, "2026-11-16");
});

test("3. Current streak including today's contribution", () => {
  const days = makeDays([
    ["2026-12-28", 1],
    ["2026-12-29", 4],
    ["2026-12-30", 2]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 3);
  assert.equal(res.currentStreakStart, "2026-12-28");
  assert.equal(res.currentStreakEnd, "2026-12-30");
});

test("4. Current streak when today has no contribution but yesterday does", () => {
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

test("5. Current streak ending when last activity is older than yesterday", () => {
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

test("6. Unsorted calendar days", () => {
  const days = makeDays([
    ["2026-12-30", 1],
    ["2026-12-28", 1],
    ["2026-12-29", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 3);
  assert.equal(res.longestStreak, 3);
});

test("7. Duplicate calendar dates", () => {
  const days = makeDays([
    ["2026-12-29", 0],
    ["2026-12-29", 3],
    ["2026-12-30", 2]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.longestStreak, 2);
});

test("8. Missing dates between contribution days break streak", () => {
  const days = makeDays([
    ["2026-12-27", 2],
    ["2026-12-29", 2],
    ["2026-12-30", 1]
  ]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 2);
  assert.equal(res.longestStreak, 2);
  assert.equal(res.longestStreakStart, "2026-12-29");
});

test("9. Single-day streaks", () => {
  const days = makeDays([["2026-12-30", 1]]);
  const res = computeStreaks(days, { today: "2026-12-30" });
  assert.equal(res.currentStreak, 1);
  assert.equal(res.longestStreak, 1);
  assert.equal(res.currentStreakStart, "2026-12-30");
  assert.equal(res.currentStreakEnd, "2026-12-30");
});

test("10. No contribution history", () => {
  const res = computeStreaks([], { today: "2026-12-30" });
  assert.equal(res.currentStreak, 0);
  assert.equal(res.longestStreak, 0);
  assert.equal(res.currentStreakStart, null);
  assert.equal(res.longestStreakStart, null);
});

test("11. Correct start and end dates with invalid dates ignored", () => {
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

test("12. Singular and plural day labels", () => {
  assert.equal(formatDaysLabel(0), "0 days");
  assert.equal(formatDaysLabel(1), "1 day");
  assert.equal(formatDaysLabel(2), "2 days");
});
