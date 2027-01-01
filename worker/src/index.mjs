const GITHUB_API = "https://api.github.com";
const MAX_RETRY_WAIT_MS = 10_000;
const DEFAULT_DELAYS_MS = [1000, 3000];

function parseRetryAfter(response, now = Date.now()) {
  const header = response?.headers?.get?.("retry-after");
  if (!header) return 0;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}

export async function dispatchWorkflow(env, {
  fetchImpl = globalThis.fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  delays = DEFAULT_DELAYS_MS,
  now = () => Date.now(),
  log = console.log,
  warn = console.warn,
} = {}) {
  const token = env?.GITHUB_DISPATCH_TOKEN;
  if (!token) throw new Error("Missing GITHUB_DISPATCH_TOKEN secret");

  const owner = env.GITHUB_OWNER || "Idanbot";
  const repo = env.GITHUB_REPO || "Idanbot";
  const workflow = env.GITHUB_WORKFLOW || "daily-profile.yml";
  const ref = env.GITHUB_REF || "main";
  const url = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`;

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "idanbot-profile-scheduler/1.0 (+https://github.com/Idanbot/Idanbot)",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const body = JSON.stringify({ ref, inputs: { scheduled: "true" } });

  const maxAttempts = delays.length + 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      const waitMs = delays[attempt - 1];
      warn(`GitHub dispatch network error (${error.message}); retrying in ${waitMs}ms.`);
      await sleep(waitMs);
      continue;
    }

    if (response.status === 204 || response.ok) {
      log(`Dispatched ${owner}/${repo}@${ref} (${workflow}) on attempt ${attempt}.`);
      return { ok: true, status: response.status, attempts: attempt };
    }

    const detail = (await response.text()).trim().slice(0, 300);
    const message = `GitHub dispatch failed (${response.status}): ${detail || response.statusText}`;
    const permanent = response.status < 500 && ![408, 425, 429].includes(response.status);
    if (permanent || attempt === maxAttempts) throw new Error(message);

    const waitMs = Math.max(delays[attempt - 1], parseRetryAfter(response, now()));
    if (waitMs > MAX_RETRY_WAIT_MS) throw new Error(`${message} (Retry-After exceeds ${MAX_RETRY_WAIT_MS}ms)`);
    warn(`${message}; retrying in ${waitMs}ms.`);
    await sleep(waitMs);
  }
}

export default {
  async scheduled(controller, env) {
    const at = new Date(controller.scheduledTime).toISOString();
    console.log(`Cron ${controller.cron} fired for ${at}`);
    await dispatchWorkflow(env);
  },
};
