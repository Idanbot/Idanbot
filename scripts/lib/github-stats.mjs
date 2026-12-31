export const featuredProjects = [
  {
    repo: "tele-home-supervisor",
    name: "Tele-Home Supervisor",
    stack: "Python",
    summary: "Telegram bot for server health, Docker logs & alerts",
  },
  {
    repo: "cf-orange-echo",
    name: "Orange Echo",
    stack: "Workers",
    summary: "Morning briefing voice pipeline & async TTS queue",
  },
  {
    repo: "the-monastery",
    name: "The Monastery",
    stack: "TypeScript",
    summary: "Self-hosted task board, calendar & SQLite FTS",
  },
];

export async function fetchGitHubActivity({
  owner = "Idanbot",
  token = process.env.GITHUB_TOKEN,
  fetchImpl = globalThis.fetch,
  warn = console.warn,
} = {}) {
  if (!token) return { projects: featuredProjects, commits: [] };
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "User-Agent": "IdanbotProfile/1.0 (+https://github.com/Idanbot/Idanbot)",
  };
  try {
    const repos = await Promise.all(featuredProjects.map(async (item) => {
      const res = await fetchImpl(`https://api.github.com/repos/${owner}/${item.repo}`, {
        headers, signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return item;
      const data = await res.json();
      return {
        ...item,
        stars: Number.isInteger(data.stargazers_count) ? data.stargazers_count : null,
        pushedAt: typeof data.pushed_at === "string" ? data.pushed_at.slice(0, 10) : null,
      };
    }));
    let commits = [];
    const evRes = await fetchImpl(`https://api.github.com/users/${owner}/events/public?per_page=12`, {
      headers, signal: AbortSignal.timeout(5000),
    });
    if (evRes.ok) {
      const events = await evRes.json();
      if (Array.isArray(events)) {
        commits = events
          .filter(e => e?.type === "PushEvent" && Array.isArray(e.payload?.commits))
          .flatMap(e => e.payload.commits.map(c => ({
            repo: String(e.repo?.name ?? "").replace(`${owner}/`, ""),
            msg: String(c.message ?? "").split("\n")[0].slice(0, 36),
          })))
          .filter(c => c.repo && c.msg)
          .slice(0, 6);
      }
    }
    return { projects: repos, commits };
  } catch (error) {
    warn(`GitHub activity unavailable (${error.message}); using defaults.`);
    return { projects: featuredProjects, commits: [] };
  }
}
