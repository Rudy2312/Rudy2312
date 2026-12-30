import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_DIR = path.join(__dirname, "data");
const OUTPUT_PATH = path.join(DATA_DIR, "github.json");

const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";

const USER_STATS_QUERY = `
  query ($login: String!, $cursor: String) {
    user(login: $login) {
      followers {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 100
        after: $cursor
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isFork
          stargazerCount
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphqlRequest(token, query, variables) {
  const response = await fetch(GITHUB_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "rudy2312-profile-generator"
    },
    body: JSON.stringify({ query, variables })
  });

  const rawText = await response.text();
  if (!response.ok) {
    throw new Error(`GitHub API HTTP ${response.status}: ${rawText}`);
  }

  let json;
  try {
    json = JSON.parse(rawText);
  } catch (err) {
    const posMatch = err.message.match(/position (\d+)/);
    const pos = posMatch ? Number(posMatch[1]) : 0;
    const start = Math.max(0, pos - 80);
    const end = Math.min(rawText.length, pos + 80);
    const snippet = rawText
      .slice(start, end)
      .replace(/[\x00-\x1F\x7F]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
    throw new Error(
      `Failed to parse GitHub GraphQL JSON (${err.message}). HTTP ${response.status}, Content-Type: ${response.headers.get("content-type") || "unknown"}. Context near error: ${snippet}`
    );
  }
  if (json.errors && json.errors.length > 0) {
    const messages = json.errors.map((err) => err.message).join("; ");
    throw new Error(`GitHub GraphQL error: ${messages}`);
  }

  return json.data;
}

function computeStreaks(days) {
  if (!Array.isArray(days) || days.length === 0) {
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

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runLength === 0) {
        runStart = day.date;
      }
      runLength += 1;
      if (runLength >= longestStreak) {
        longestStreak = runLength;
        longestStreakStart = runStart;
        longestStreakEnd = day.date;
      }
    } else {
      runLength = 0;
      runStart = null;
    }
  }

  // Current streak: count backwards from the latest day (allowing today to be 0 if yesterday was active)
  let currentStreak = 0;
  let currentStreakStart = null;
  let currentStreakEnd = null;

  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx -= 1;
  }

  if (idx >= 0 && days[idx].contributionCount > 0) {
    currentStreakEnd = days[idx].date;
    while (idx >= 0 && days[idx].contributionCount > 0) {
      currentStreak += 1;
      currentStreakStart = days[idx].date;
      idx -= 1;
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

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log(
      "No GITHUB_TOKEN environment variable found. Skipping GitHub data fetch (render.mjs will use sample data if github.json is absent)."
    );
    return;
  }

  const configRaw = await fs.readFile(CONFIG_PATH, "utf8");
  const config = JSON.parse(configRaw);
  const username = config.username;

  if (!username) {
    throw new Error("Missing 'username' in profile/config.json");
  }

  let cursor = null;
  let hasNextPage = true;
  let userMeta = null;
  const allRepos = [];

  while (hasNextPage) {
    const data = await graphqlRequest(token, USER_STATS_QUERY, {
      login: username,
      cursor
    });

    if (!data?.user) {
      throw new Error(`GitHub user '${username}' not found.`);
    }

    if (!userMeta) {
      userMeta = {
        followers: data.user.followers?.totalCount ?? 0,
        contributionsCollection: data.user.contributionsCollection,
        publicReposCount: data.user.repositories?.totalCount ?? 0
      };
    }

    const reposPage = data.user.repositories;
    if (reposPage?.nodes) {
      allRepos.push(...reposPage.nodes);
    }

    hasNextPage = Boolean(reposPage?.pageInfo?.hasNextPage);
    cursor = reposPage?.pageInfo?.endCursor ?? null;
  }

  let totalStars = 0;
  const languageBytes = new Map();

  for (const repo of allRepos) {
    totalStars += repo.stargazerCount ?? 0;
    if (repo.isFork) {
      continue;
    }
    const edges = repo.languages?.edges ?? [];
    for (const edge of edges) {
      const name = edge.node?.name;
      const size = edge.size ?? 0;
      if (!name || size <= 0) {
        continue;
      }
      languageBytes.set(name, (languageBytes.get(name) ?? 0) + size);
    }
  }

  const totalLanguageBytes = Array.from(languageBytes.values()).reduce(
    (sum, val) => sum + val,
    0
  );

  const languages = Array.from(languageBytes.entries())
    .map(([name, bytes]) => ({
      name,
      bytes,
      percentage:
        totalLanguageBytes > 0
          ? Number(((bytes / totalLanguageBytes) * 100).toFixed(2))
          : 0
    }))
    .sort((a, b) => b.bytes - a.bytes);

  const calendar = userMeta.contributionsCollection.contributionCalendar;
  const days = (calendar?.weeks ?? []).flatMap((w) => w.contributionDays ?? []);
  const streaks = computeStreaks(days);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username,
    stats: {
      commits: userMeta.contributionsCollection.totalCommitContributions ?? 0,
      pullRequests:
        userMeta.contributionsCollection.totalPullRequestContributions ?? 0,
      issues: userMeta.contributionsCollection.totalIssueContributions ?? 0,
      stars: totalStars,
      repositories: userMeta.publicReposCount ?? allRepos.length,
      followers: userMeta.followers ?? 0
    },
    languages,
    calendar: {
      totalContributions: calendar?.totalContributions ?? 0,
      weeks: calendar?.weeks ?? [],
      streaks
    }
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2), "utf8");
  console.log(
    `Fetched GitHub data for ${username} -> ${path.relative(ROOT_DIR, OUTPUT_PATH)}`
  );
}

main().catch((err) => {
  console.error("Failed to fetch GitHub data:", err.message);
  process.exitCode = 1;
});
