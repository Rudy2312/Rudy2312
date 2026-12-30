import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";
import { computeStreaks, formatDaysLabel } from "./streaks.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const AVATAR_PATH = path.join(__dirname, "avatar.jpg");
const GITHUB_DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

const FONT_PATH = path.join(
  ROOT_DIR,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-400-normal.woff2"
);

// 5x7 pixel font for header name
const PIXEL_FONT_5X7 = {
  R: [
    "11110",
    "10001",
    "10001",
    "11110",
    "10100",
    "10010",
    "10001"
  ],
  U: [
    "10001",
    "10001",
    "10001",
    "10001",
    "10001",
    "10001",
    "01110"
  ],
  D: [
    "11110",
    "10001",
    "10001",
    "10001",
    "10001",
    "10001",
    "11110"
  ],
  Y: [
    "10001",
    "10001",
    "01010",
    "00100",
    "00100",
    "00100",
    "00100"
  ]
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function shortHash(input) {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 7);
}

function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function getIconSvgPath(slug) {
  if (slug) {
    const key =
      "si" + slug.charAt(0).toUpperCase() + slug.slice(1).toLowerCase();
    const icon = simpleIcons[key];
    if (icon?.path) {
      return { path: icon.path, isFallback: false };
    }
  }
  // Simple custom line icon fallback (24x24 viewBox)
  return {
    path: "M4 4h16v16H4V4zm3 4v8h10V8H7z",
    isFallback: true
  };
}

function buildSampleGitHubData(username) {
  const weeks = [];
  const today = new Date("2026-12-30T00:00:00Z");
  for (let w = 51; w >= 0; w--) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(today);
      dt.setUTCDate(today.getUTCDate() - (w * 7 + (6 - d)));
      const seed = (w * 7 + d) % 5;
      days.push({
        date: dt.toISOString().slice(0, 10),
        contributionCount: seed === 0 ? 0 : seed * 2,
        contributionLevel:
          seed === 0
            ? "NONE"
            : seed === 1
              ? "FIRST_QUARTILE"
              : seed === 2
                ? "SECOND_QUARTILE"
                : seed === 3
                  ? "THIRD_QUARTILE"
                  : "FOURTH_QUARTILE"
      });
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 142,
      pullRequests: 18,
      issues: 12,
      stars: 24,
      repositories: 16,
      followers: 15
    },
    languages: [
      { name: "JavaScript", bytes: 48000, percentage: 48 },
      { name: "TypeScript", bytes: 26000, percentage: 26 },
      { name: "Python", bytes: 14000, percentage: 14 },
      { name: "C++", bytes: 8000, percentage: 8 },
      { name: "CSS", bytes: 4000, percentage: 4 }
    ],
    calendar: {
      totalContributions: 312,
      weeks,
      streaks: {
        currentStreak: 4,
        currentStreakStart: "2026-12-27",
        currentStreakEnd: "2026-12-30",
        longestStreak: 14,
        longestStreakStart: "2026-11-02",
        longestStreakEnd: "2026-11-15"
      }
    }
  };
}

async function createFontFaceCss(fontBuffer, textContent) {
  const uniqueChars = Array.from(new Set(textContent + " 0123456789")).join("");
  const subset = await subsetFont(fontBuffer, uniqueChars, {
    targetFormat: "woff2"
  });
  const base64 = subset.toString("base64");
  return `@font-face {
  font-family: 'JetBrains Mono';
  src: url(data:font/woff2;base64,${base64}) format('woff2');
  font-weight: 400;
  font-style: normal;
}`;
}

function wrapSvg({ width, height, fontCss, styleCss, theme, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">
  <style>
    ${fontCss}
    * { font-family: 'JetBrains Mono', monospace; }
    .card-bg { fill: ${theme.card}; stroke: ${theme.border}; stroke-width: 1.5; }
    .text-main { fill: ${theme.text}; }
    .text-sec { fill: ${theme.secondaryText}; }
    @keyframes popLoop {
      0%, 4% { opacity: 0; transform: scale(0.6); }
      14%, 82% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.6); }
    }
    @keyframes fadeLoop {
      0%, 5% { opacity: 0; }
      15%, 82% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    .sq-anim {
      transform-box: fill-box;
      transform-origin: center;
      animation: popLoop 12s ease-in-out infinite;
    }
    .fade-anim {
      animation: fadeLoop 12s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .sq-anim, .fade-anim {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
    }
    ${styleCss || ""}
  </style>
  <rect class="card-bg" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="12" />
  ${body}
</svg>`;
}

async function processAvatarGrid(avatarPath) {
  const { data, info } = await sharp(avatarPath)
    .resize(40, 40, { fit: "cover", position: "attention" })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const grid = [];
  for (let y = 0; y < info.height; y++) {
    const row = [];
    for (let x = 0; x < info.width; x++) {
      const val = data[y * info.width + x];
      // Map 0..255 to 0..6 (7 levels)
      const level = Math.min(6, Math.floor((val / 256) * 7));
      row.push(level);
    }
    grid.push(row);
  }
  return grid;
}

function getSevenShades(theme, isDark) {
  const s = theme.squares;
  if (isDark) {
    return [s[0], s[0], s[1], s[2], s[2], s[3], s[4]];
  }
  return [s[4], s[4], s[3], s[2], s[2], s[1], s[0]];
}

async function renderHeaderCard(config, theme, isDark, avatarGrid, fontBuffer) {
  const width = 1280;
  const height = 420;
  const shades = getSevenShades(theme, isDark);

  let avatarSvg = "";
  const sqSize = 7;
  const gap = 1.5;
  const startX = 48;
  const startY = 40;

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const level = avatarGrid[y][x];
      const fill = shades[level];
      const delay = ((x + y) * 0.015).toFixed(2);
      avatarSvg += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${(
        startX +
        x * (sqSize + gap)
      ).toFixed(1)}" y="${(startY + y * (sqSize + gap)).toFixed(
        1
      )}" width="${sqSize}" height="${sqSize}" rx="2" fill="${fill}" />`;
    }
  }

  // Right side: 5x7 pixel font for headerName
  const nameChars = config.headerName.toUpperCase().split("");
  let nameSvg = "";
  const pSize = 14;
  const pGap = 3;
  const nameStartX = 450;
  const nameStartY = 64;

  nameChars.forEach((ch, cIdx) => {
    const glyph = PIXEL_FONT_5X7[ch];
    if (!glyph) return;
    const offsetX = nameStartX + cIdx * (5 * (pSize + pGap) + 22);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        const active = glyph[r][c] === "1";
        const fill = active ? theme.squares[3] : theme.squares[0];
        const delay = (0.2 + cIdx * 0.15 + c * 0.05).toFixed(2);
        nameSvg += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
          offsetX + c * (pSize + pGap)
        }" y="${
          nameStartY + r * (pSize + pGap)
        }" width="${pSize}" height="${pSize}" rx="3" fill="${fill}" />`;
      }
    }
  });

  const roleLines = wrapText(config.role, 58);
  const roleSvg = roleLines
    .map(
      (line, idx) =>
        `<text class="text-main fade-anim" style="animation-delay:${(
          0.6 +
          idx * 0.1
        ).toFixed(2)}s" x="450" y="${235 + idx * 28}" font-size="18">${escapeXml(
          line
        )}</text>`
    )
    .join("");

  const locSvg = `<text class="text-sec fade-anim" style="animation-delay:0.85s" x="450" y="${
    245 + roleLines.length * 28
  }" font-size="15">${escapeXml(config.location)}</text>`;

  const textUsed = config.headerName + config.role + config.location;
  const fontCss = await createFontFaceCss(fontBuffer, textUsed);

  return wrapSvg({
    width,
    height,
    fontCss,
    theme,
    body: `${avatarSvg}${nameSvg}${roleSvg}${locSvg}`
  });
}

async function renderAboutCard(config, theme, fontBuffer) {
  const width = 1280;
  const height = 300;
  let body = `<text class="text-sec" x="44" y="48" font-size="14">git log --oneline --graph --decorate</text>`;
  let textUsed = "git log --oneline --graph --decorate (HEAD -> main) *";

  const startY = 92;
  const rowH = 52;

  config.about.forEach((entry, idx) => {
    const y = startY + idx * rowH;
    const hash = shortHash(`${entry.label}|${entry.date}|${entry.message}`);
    const headTag = entry.isHead ? " (HEAD -> main)" : "";
    const delay = (idx * 0.2).toFixed(2);

    if (idx < config.about.length - 1) {
      body += `<line class="fade-anim" style="animation-delay:${delay}s" x1="54" y1="${
        y + 8
      }" x2="54" y2="${y + rowH - 8}" stroke="${
        theme.squares[2]
      }" stroke-width="2" />`;
    }
    body += `<rect class="sq-anim" style="animation-delay:${delay}s" x="48" y="${
      y - 10
    }" width="12" height="12" rx="3" fill="${theme.squares[3]}" />`;

    const lineText = `${hash}${headTag}  ${entry.message}`;
    textUsed += lineText + entry.date;

    body += `<text class="fade-anim" style="animation-delay:${delay}s" x="78" y="${y}" font-size="15">
      <tspan fill="${theme.squares[3]}">${escapeXml(hash)}</tspan>
      ${
        headTag
          ? `<tspan fill="${theme.squares[4]}">${escapeXml(headTag)}</tspan>`
          : ""
      }
      <tspan class="text-main">  ${escapeXml(entry.message)}</tspan>
    </text>`;
    body += `<text class="text-sec fade-anim" style="animation-delay:${delay}s" x="1236" y="${y}" font-size="14" text-anchor="end">${escapeXml(
      entry.date
    )}</text>`;
  });

  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderStackCard(config, theme, fontBuffer) {
  const width = 1280;
  const height = 310;
  let body = `<text class="text-sec" x="44" y="44" font-size="14">TECH STACK</text>`;
  let textUsed = "TECH STACK";

  const cols = 8;
  const tileW = 136;
  const tileH = 96;
  const gap = 14;
  const startX = 44;
  const startY = 68;

  config.stack.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = startX + col * (tileW + gap);
    const y = startY + row * (tileH + gap);
    const delay = (idx * 0.06).toFixed(2);
    const { path: iconPath } = getIconSvgPath(item.slug);
    textUsed += item.name;

    body += `<g class="sq-anim" style="animation-delay:${delay}s">
      <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="8" fill="${
      theme.squares[0]
    }" stroke="${theme.border}" stroke-width="1" />
      <g transform="translate(${x + tileW / 2 - 14}, ${y + 18}) scale(1.15)">
        <path d="${iconPath}" fill="${theme.squares[3]}" />
      </g>
      <text class="text-main" x="${x + tileW / 2}" y="${
      y + 76
    }" font-size="12" text-anchor="middle">${escapeXml(item.name)}</text>
    </g>`;
  });

  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderStatsCard(githubData, theme, fontBuffer) {
  const width = 630;
  const height = 340;
  const stats = githubData.stats;
  const items = [
    { label: "Commits", value: stats.commits },
    { label: "PRs", value: stats.pullRequests },
    { label: "Issues", value: stats.issues },
    { label: "Stars", value: stats.stars },
    { label: "Repos", value: stats.repositories }
  ];

  let textUsed = "GITHUB STATS Sample data";
  let body = `<text class="text-sec" x="36" y="44" font-size="14">GITHUB STATS</text>`;
  if (githubData.isSample) {
    body += `<text class="text-sec" x="594" y="44" font-size="12" text-anchor="end">Sample data</text>`;
  }

  const maxSquares = 10;
  const sqSize = 16;
  const sqGap = 4;
  const colW = 108;
  const baseY = 276;

  items.forEach((item, idx) => {
    const x = 52 + idx * colW;
    const count = Math.max(
      1,
      Math.min(maxSquares, Math.round(Math.log10(item.value + 1) * 3.5))
    );
    textUsed += item.label + String(item.value);

    for (let s = 0; s < count; s++) {
      const y = baseY - (s + 1) * (sqSize + sqGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((s / maxSquares) * 4));
      const delay = (idx * 0.15 + s * 0.05).toFixed(2);
      body += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
        x + 20
      }" y="${y}" width="${sqSize}" height="${sqSize}" rx="3" fill="${
        theme.squares[shadeIdx]
      }" />`;
    }

    const topY = baseY - count * (sqSize + sqGap) - 10;
    body += `<text class="text-main fade-anim" style="animation-delay:${(
      idx * 0.15 +
      0.2
    ).toFixed(2)}s" x="${
      x + 28
    }" y="${topY}" font-size="15" text-anchor="middle">${item.value}</text>`;
    body += `<text class="text-sec" x="${
      x + 28
    }" y="304" font-size="12" text-anchor="middle">${escapeXml(
      item.label
    )}</text>`;
  });

  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderLanguagesCard(githubData, theme, fontBuffer) {
  const width = 630;
  const height = 340;
  const langs = githubData.languages.slice(0, 5);
  let textUsed = "LANGUAGES Sample data";
  let body = `<text class="text-sec" x="36" y="44" font-size="14">LANGUAGES</text>`;
  if (githubData.isSample) {
    body += `<text class="text-sec" x="594" y="44" font-size="12" text-anchor="end">Sample data</text>`;
  }

  // Build 100 cells
  const cells = [];
  langs.forEach((lang, lIdx) => {
    const count = Math.round(lang.percentage);
    for (let i = 0; i < count && cells.length < 100; i++) {
      cells.push(theme.squares[Math.min(4, 4 - lIdx)]);
    }
  });
  while (cells.length < 100) {
    cells.push(theme.squares[0]);
  }

  const sqSize = 18;
  const gap = 4;
  const startX = 36;
  const startY = 72;

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const delay = (i * 0.015).toFixed(2);
    body += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
      startX + c * (sqSize + gap)
    }" y="${
      startY + r * (sqSize + gap)
    }" width="${sqSize}" height="${sqSize}" rx="3" fill="${cells[i]}" />`;
  }

  langs.forEach((lang, idx) => {
    const y = 94 + idx * 42;
    const color = theme.squares[Math.min(4, 4 - idx)];
    const label = `${lang.name} (${lang.percentage}%)`;
    textUsed += label;
    body += `<rect x="292" y="${
      y - 12
    }" width="14" height="14" rx="3" fill="${color}" />`;
    body += `<text class="text-main" x="318" y="${y}" font-size="14">${escapeXml(
      label
    )}</text>`;
  });

  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderStreakCard(githubData, theme, fontBuffer) {
  const width = 1280;
  const height = 310;
  const cal = githubData.calendar;
  const weeks = cal.weeks || [];
  const allDays = weeks.flatMap((w) => w.contributionDays || []);
  const streaks = computeStreaks(allDays);

  let textUsed =
    "CONTRIBUTION STREAK Total Contributions Current Longest Sample data day days Less More to - ()";
  let body = `<text class="text-sec" x="44" y="44" font-size="14">CONTRIBUTION STREAK</text>`;
  if (githubData.isSample) {
    body += `<text class="text-sec" x="1236" y="44" font-size="12" text-anchor="end">Sample data</text>`;
  }

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4
  };

  const numWeeks = Math.max(1, weeks.length);
  const colStep = Math.floor(820 / numWeeks);
  const sq = Math.max(10, Math.min(13, colStep - 3));
  const startX = 44;
  const startY = 76;

  weeks.forEach((week, wIdx) => {
    (week.contributionDays || []).forEach((day, dIdx) => {
      const inLongest =
        streaks.longestStreakStart &&
        day.date >= streaks.longestStreakStart &&
        day.date <= streaks.longestStreakEnd;
      const lvl = levelMap[day.contributionLevel] ?? 0;
      const fill = inLongest ? theme.squares[4] : theme.squares[lvl];
      const delay = inLongest
        ? (0.4 + wIdx * 0.02).toFixed(2)
        : (wIdx * 0.01).toFixed(2);
      body += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
        startX + wIdx * colStep
      }" y="${
        startY + dIdx * (sq + 3)
      }" width="${sq}" height="${sq}" rx="2" fill="${fill}" />`;
    });
  });

  // Subtle contribution legend
  const legendY = startY + 7 * (sq + 3) + 18;
  body += `<text class="text-sec" x="44" y="${legendY + 10}" font-size="11">Less</text>`;
  theme.squares.forEach((c, idx) => {
    body += `<rect x="${80 + idx * 16}" y="${legendY}" width="12" height="12" rx="2" fill="${c}" />`;
  });
  body += `<text class="text-sec" x="166" y="${legendY + 10}" font-size="11">More</text>`;

  const statsX = 900;
  const currentDates =
    streaks.currentStreakStart && streaks.currentStreakEnd
      ? ` (${streaks.currentStreakStart} to ${streaks.currentStreakEnd})`
      : "";
  const longestDates =
    streaks.longestStreakStart && streaks.longestStreakEnd
      ? ` (${streaks.longestStreakStart} to ${streaks.longestStreakEnd})`
      : "";

  const rows = [
    { label: "Total Contributions", value: `${cal.totalContributions}` },
    {
      label: "Current Streak",
      value: `${formatDaysLabel(streaks.currentStreak)}${currentDates}`
    },
    {
      label: "Longest Streak",
      value: `${formatDaysLabel(streaks.longestStreak)}${longestDates}`
    }
  ];

  rows.forEach((r, idx) => {
    const y = 96 + idx * 62;
    textUsed += r.label + r.value;
    body += `<text class="text-sec" x="${statsX}" y="${y}" font-size="13">${escapeXml(
      r.label
    )}</text>`;
    body += `<text class="text-main" x="${statsX}" y="${
      y + 24
    }" font-size="16">${escapeXml(r.value)}</text>`;
  });

  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderProjectsHeadingCard(theme, fontBuffer) {
  const width = 1280;
  const height = 84;
  const title = "FEATURED PROJECTS";
  const fontCss = await createFontFaceCss(fontBuffer, title);
  const body = `<rect class="sq-anim" x="44" y="34" width="14" height="14" rx="3" fill="${theme.squares[3]}" />
  <text class="text-main" x="72" y="47" font-size="18">${title}</text>`;
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderProjectCard(project, theme, fontBuffer) {
  const width = 630;
  const height = 250;
  const descLines = wrapText(project.description, 56).slice(0, 3);
  let textUsed =
    project.name + project.language + descLines.join("") + project.tags.join("");

  let body = `<text class="text-main" x="32" y="48" font-size="18">${escapeXml(
    project.name
  )}</text>`;

  descLines.forEach((line, idx) => {
    body += `<text class="text-sec" x="32" y="${
      86 + idx * 24
    }" font-size="14">${escapeXml(line)}</text>`;
  });

  body += `<circle cx="38" cy="196" r="6" fill="${theme.squares[3]}" />`;
  body += `<text class="text-main" x="54" y="201" font-size="13">${escapeXml(
    project.language
  )}</text>`;

  let tagX = 180;
  project.tags.slice(0, 3).forEach((tag, idx) => {
    const tagW = tag.length * 8 + 20;
    const delay = (idx * 0.1).toFixed(2);
    body += `<g class="sq-anim" style="animation-delay:${delay}s">
      <rect x="${tagX}" y="182" width="${tagW}" height="26" rx="5" fill="${
      theme.squares[0]
    }" stroke="${theme.border}" stroke-width="1" />
      <text class="text-sec" x="${
        tagX + tagW / 2
      }" y="199" font-size="11" text-anchor="middle">${escapeXml(tag)}</text>
    </g>`;
    tagX += tagW + 10;
  });

  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderLinkCard(key, theme, fontBuffer) {
  const width = 280;
  const height = 110;
  const labels = {
    github: "GitHub",
    linkedin: "LinkedIn",
    portfolio: "Portfolio",
    discord: "Discord",
    email: "Email"
  };
  const slugs = {
    github: "github",
    linkedin: "linkedin",
    portfolio: "vercel",
    discord: "discord",
    email: "gmail"
  };

  const label = labels[key] || key;
  const { path: iconPath } = getIconSvgPath(slugs[key]);
  const fontCss = await createFontFaceCss(fontBuffer, label);

  const body = `<g class="sq-anim" transform="translate(36, 39) scale(1.3)">
      <path d="${iconPath}" fill="${theme.squares[3]}" />
    </g>
    <text class="text-main" x="92" y="61" font-size="18">${escapeXml(
      label
    )}</text>`;

  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderFooterCard(theme, fontBuffer) {
  const width = 1280;
  const height = 130;
  const cmd = "$ git push origin main";
  const done = "Everything up-to-date";
  const fontCss = await createFontFaceCss(fontBuffer, cmd + done);

  let bars = "";
  for (let i = 0; i < 24; i++) {
    const delay = (0.1 + i * 0.04).toFixed(2);
    bars += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
      44 + i * 18
    }" y="62" width="14" height="14" rx="2" fill="${theme.squares[3]}" />`;
  }

  const body = `<text class="text-main" x="44" y="44" font-size="15">${cmd}</text>
    ${bars}
    <text class="text-sec fade-anim" style="animation-delay:1.1s" x="492" y="74" font-size="14">${done}</text>`;

  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderHeaderPortfolioCard(config, theme, fontBuffer) {
  const width = 360;
  const height = 360;
  const label = config.headerPortfolio?.label || "PORTFOLIO";
  const subtitle = "EXPLORE MY WORK";
  const cta = "VISIT SITE";
  const textUsed = `${label}${subtitle}${cta}↗`;
  const fontCss = await createFontFaceCss(fontBuffer, textUsed);
  const { path: globePath } = getIconSvgPath("vercel");

  // Decorative 4x4 contribution-style square grid in top-right
  let decoSquares = "";
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const shade = theme.squares[Math.min(4, (r + c) % 5)];
      const delay = ((r + c) * 0.08).toFixed(2);
      decoSquares += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
        268 + c * 20
      }" y="${34 + r * 20}" width="14" height="14" rx="3" fill="${shade}" />`;
    }
  }

  const body = `${decoSquares}
    <g class="sq-anim" style="animation-delay:0.1s" transform="translate(36, 44) scale(2.2)">
      <path d="${globePath}" fill="${theme.squares[3]}" />
    </g>
    <text class="text-main fade-anim" style="animation-delay:0.2s" x="36" y="188" font-size="30">${escapeXml(
      label
    )}</text>
    <text class="text-sec fade-anim" style="animation-delay:0.28s" x="36" y="224" font-size="14">${subtitle}</text>
    <g class="sq-anim" style="animation-delay:0.35s">
      <rect x="36" y="268" width="288" height="52" rx="8" fill="${
        theme.squares[0]
      }" stroke="${theme.squares[3]}" stroke-width="1.5" />
      <text class="text-main" x="58" y="300" font-size="15">${cta}</text>
      <text x="292" y="301" font-size="20" fill="${
        theme.squares[3]
      }">↗</text>
    </g>`;

  return wrapSvg({ width, height, fontCss, theme, body });
}

async function renderThemeOptionCard(optionName, optionTheme, cardTheme, fontBuffer) {
  const width = 300;
  const height = 136;
  const title = optionName.toUpperCase();
  const accent = optionTheme.squares[3];
  const textUsed = `${title}${accent}THEME`;
  const fontCss = await createFontFaceCss(fontBuffer, textUsed);

  let swatches = "";
  optionTheme.squares.forEach((sqColor, idx) => {
    const delay = (idx * 0.07).toFixed(2);
    swatches += `<rect class="sq-anim" style="animation-delay:${delay}s" x="${
      24 + idx * 34
    }" y="76" width="26" height="26" rx="5" fill="${sqColor}" stroke="${
      cardTheme.border
    }" stroke-width="1" />`;
  });

  const body = `<rect class="sq-anim" x="24" y="26" width="14" height="14" rx="3" fill="${accent}" />
    <text class="text-main" x="48" y="38" font-size="16">${escapeXml(title)}</text>
    <text class="text-sec" x="276" y="38" font-size="12" text-anchor="end">${escapeXml(
      accent
    )}</text>
    ${swatches}`;

  return wrapSvg({ width, height, fontCss, theme: cardTheme, body });
}

function pictureTag(themeName, name, alt, widthAttr) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${themeName}/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${themeName}/${name}-light.svg" />
  <img alt="${escapeXml(alt)}" src="profile/cards/${themeName}/${name}-light.svg" width="${widthAttr}" />
</picture>`;
}

async function main() {
  // Check avatar.jpg first
  try {
    await fs.access(AVATAR_PATH);
  } catch {
    console.log(
      "Missing profile/avatar.jpg. Please add a clear, front-facing photograph at profile/avatar.jpg and run render again."
    );
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const fontBuffer = await fs.readFile(FONT_PATH);
  const avatarGrid = await processAvatarGrid(AVATAR_PATH);

  let githubData;
  try {
    const raw = await fs.readFile(GITHUB_DATA_PATH, "utf8");
    githubData = JSON.parse(raw);
    githubData.isSample = false;
  } catch {
    githubData = buildSampleGitHubData(config.username);
  }

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const themeNames = config.design?.availableThemes || ["red"];
  const activeTheme = config.design?.activeTheme || "red";

  for (const themeName of themeNames) {
    const themePair = config.themes[themeName];
    if (!themePair) continue;
    const themeDir = path.join(CARDS_DIR, themeName);
    await fs.mkdir(themeDir, { recursive: true });

    const modes = [
      { name: "light", data: themePair.light, isDark: false },
      { name: "dark", data: themePair.dark, isDark: true }
    ];

    for (const t of modes) {
      await fs.writeFile(
        path.join(themeDir, `header-${t.name}.svg`),
        await renderHeaderCard(config, t.data, t.isDark, avatarGrid, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `header-portfolio-${t.name}.svg`),
        await renderHeaderPortfolioCard(config, t.data, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `about-${t.name}.svg`),
        await renderAboutCard(config, t.data, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `stack-${t.name}.svg`),
        await renderStackCard(config, t.data, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `stats-${t.name}.svg`),
        await renderStatsCard(githubData, t.data, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `languages-${t.name}.svg`),
        await renderLanguagesCard(githubData, t.data, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `streak-${t.name}.svg`),
        await renderStreakCard(githubData, t.data, fontBuffer)
      );
      await fs.writeFile(
        path.join(themeDir, `projects-heading-${t.name}.svg`),
        await renderProjectsHeadingCard(t.data, fontBuffer)
      );

      for (let i = 0; i < config.projects.length; i++) {
        await fs.writeFile(
          path.join(themeDir, `project-${i}-${t.name}.svg`),
          await renderProjectCard(config.projects[i], t.data, fontBuffer)
        );
      }

      for (const [key, url] of Object.entries(config.links)) {
        if (!url) continue;
        await fs.writeFile(
          path.join(themeDir, `link-${key}-${t.name}.svg`),
          await renderLinkCard(key, t.data, fontBuffer)
        );
      }

      await fs.writeFile(
        path.join(themeDir, `footer-${t.name}.svg`),
        await renderFooterCard(t.data, fontBuffer)
      );

      for (const optionName of themeNames) {
        const optionPair = config.themes[optionName];
        if (!optionPair) continue;
        await fs.writeFile(
          path.join(themeDir, `theme-option-${optionName}-${t.name}.svg`),
          await renderThemeOptionCard(
            optionName,
            optionPair[t.name],
            t.data,
            fontBuffer
          )
        );
      }
    }
  }

  // Generate README.md
  const activeLinks = Object.entries(config.links).filter(([, url]) =>
    Boolean(url)
  );
  const linksHtml = activeLinks
    .map(
      ([key, url]) =>
        `<a href="${escapeXml(url)}">${pictureTag(
          activeTheme,
          `link-${key}`,
          `${key} link`,
          "31%"
        )}</a>`
    )
    .join("\n  ");

  const portfolioUrl = config.headerPortfolio?.url || "";
  const headerSection = portfolioUrl
    ? `<table>
  <tr>
    <td width="74%" valign="middle">
      ${pictureTag(activeTheme, "header", `${config.headerName} - ${config.role}`, "100%")}
    </td>
    <td width="25%" valign="middle">
      <a href="${escapeXml(portfolioUrl)}">${pictureTag(
        activeTheme,
        "header-portfolio",
        "Portfolio - Explore My Work",
        "100%"
      )}</a>
    </td>
  </tr>
</table>`
    : pictureTag(activeTheme, "header", `${config.headerName} - ${config.role}`, "100%");

  const themeStudioCards = themeNames
    .map(
      (tName) =>
        `<a href="profile/cards/${tName}/header-light.svg">${pictureTag(
          activeTheme,
          `theme-option-${tName}`,
          `${tName.toUpperCase()} theme preview`,
          "23%"
        )}</a>`
    )
    .join("\n  ");

  const readme = `<div align="center">

${headerSection}

<h3>THEME STUDIO</h3>
<p>
  ${themeStudioCards}
</p>
<p><sub>To change your live profile theme, edit design.activeTheme in profile/config.json to red, yellow, green, or blue. Run npm run render and push the updated files.</sub></p>

${pictureTag(activeTheme, "about", "About - Git log", "100%")}

${pictureTag(activeTheme, "stack", "Technology Stack", "100%")}

<p>
  ${pictureTag(activeTheme, "stats", "GitHub Stats", "49%")}
  ${pictureTag(activeTheme, "languages", "Top Languages", "49%")}
</p>

${pictureTag(activeTheme, "streak", "Contribution Streak", "100%")}

${pictureTag(activeTheme, "projects-heading", "Featured Projects", "100%")}

<p>
  <a href="${escapeXml(config.projects[0].url)}">${pictureTag(
    activeTheme,
    "project-0",
    config.projects[0].name,
    "49%"
  )}</a>
  <a href="${escapeXml(config.projects[1].url)}">${pictureTag(
    activeTheme,
    "project-1",
    config.projects[1].name,
    "49%"
  )}</a>
</p>

<p>
  <a href="${escapeXml(config.projects[2].url)}">${pictureTag(
    activeTheme,
    "project-2",
    config.projects[2].name,
    "49%"
  )}</a>
  <a href="${escapeXml(config.projects[3].url)}">${pictureTag(
    activeTheme,
    "project-3",
    config.projects[3].name,
    "49%"
  )}</a>
</p>

<p>
  ${linksHtml}
</p>

${pictureTag(activeTheme, "footer", "git push origin main - Everything up-to-date", "100%")}

</div>
`;

  await fs.writeFile(README_PATH, readme, "utf8");
  console.log("Rendered all SVG cards and updated README.md");
}

main().catch((err) => {
  console.error("Failed to render profile cards:", err);
  process.exitCode = 1;
});
