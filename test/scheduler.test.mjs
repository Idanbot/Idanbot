import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadDotEnv, wranglerEnv } from "../scripts/deploy-scheduler.mjs";
import { publicationSlot } from "../scripts/render-profile.mjs";
import worker, { dispatchWorkflow } from "../worker/src/index.mjs";

const env = {
  GITHUB_DISPATCH_TOKEN: "github_pat_test_token",
  GITHUB_OWNER: "Idanbot",
  GITHUB_REPO: "Idanbot",
  GITHUB_WORKFLOW: "daily-profile.yml",
  GITHUB_REF: "main",
};

const silent = { log() {}, warn() {}, sleep() {} };

test("dispatchWorkflow posts scheduled workflow_dispatch with expected headers and payload", async () => {
  const requests = [];
  const result = await dispatchWorkflow(env, {
    ...silent,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return new Response(null, { status: 204 });
    },
  });
  assert.deepEqual(result, { ok: true, status: 204, attempts: 1 });
  assert.equal(requests.length, 1);
  const [{ url, options }] = requests;
  assert.equal(url, "https://api.github.com/repos/Idanbot/Idanbot/actions/workflows/daily-profile.yml/dispatches");
  assert.equal(options.method, "POST");
  assert.equal(options.headers.Authorization, "Bearer github_pat_test_token");
  assert.equal(options.headers.Accept, "application/vnd.github+json");
  assert.equal(options.headers["X-GitHub-Api-Version"], "2022-11-28");
  assert.deepEqual(JSON.parse(options.body), { ref: "main", inputs: { scheduled: "true" } });
});

test("dispatchWorkflow requires GITHUB_DISPATCH_TOKEN", async () => {
  await assert.rejects(
    () => dispatchWorkflow({ ...env, GITHUB_DISPATCH_TOKEN: "" }, silent),
    /Missing GITHUB_DISPATCH_TOKEN/
  );
});

test("dispatchWorkflow retries transient errors and respects short Retry-After", async () => {
  const delays = [];
  let calls = 0;
  const result = await dispatchWorkflow(env, {
    ...silent,
    sleep: ms => delays.push(ms),
    fetchImpl: async () => {
      calls++;
      if (calls === 1) throw new DOMException("Timed out", "TimeoutError");
      if (calls === 2) return new Response("rate limited", { status: 429, headers: { "Retry-After": "4" } });
      return new Response(null, { status: 204 });
    },
  });
  assert.deepEqual(delays, [1000, 4000]);
  assert.deepEqual(result, { ok: true, status: 204, attempts: 3 });
});

test("dispatchWorkflow fails fast on permanent 4xx errors and long Retry-After waits", async () => {
  for (const [status, headers] of [[401, {}], [403, {}], [404, {}], [422, {}], [429, { "Retry-After": "60" }]]) {
    let calls = 0;
    await assert.rejects(
      () => dispatchWorkflow(env, {
        ...silent,
        fetchImpl: async () => {
          calls++;
          return new Response("denied", { status, headers });
        },
      }),
      new RegExp(`GitHub dispatch failed \\(${status}\\)`)
    );
    assert.equal(calls, 1, `status ${status}`);
  }
});

test("dispatchWorkflow throws after exhausting retries on persistent 5xx errors", async () => {
  const delays = [];
  let calls = 0;
  await assert.rejects(
    () => dispatchWorkflow(env, {
      ...silent,
      sleep: ms => delays.push(ms),
      fetchImpl: async () => {
        calls++;
        return new Response("upstream error", { status: 503 });
      },
    }),
    /GitHub dispatch failed \(503\): upstream error/
  );
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1000, 3000]);
});

test("worker scheduled handler dispatches via global fetch", async t => {
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(null, { status: 204 });
  };
  console.log = () => {};
  t.after(() => {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
  });

  await worker.scheduled({ cron: "5 * * * *", scheduledTime: Date.parse("2027-01-01T17:05:00Z") }, env);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/actions\/workflows\/daily-profile\.yml\/dispatches$/);
});

test("wrangler.jsonc locks down HTTP access and aligns its hourly cron with publicationSlot", async () => {
  const raw = await readFile(new URL("../worker/wrangler.jsonc", import.meta.url), "utf8");
  const stripped = raw.replace(/^\s*\/\/.*$/gm, "");
  const config = JSON.parse(stripped);
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.vars.GITHUB_WORKFLOW, "daily-profile.yml");
  assert.deepEqual(config.triggers.crons, ["5 * * * *"]);
  assert.equal(publicationSlot(new Date("2027-01-01T17:05:00Z")), "2027-01-01T17:00:00.000Z");
  assert.equal(publicationSlot(new Date("2027-01-01T18:05:00Z")), "2027-01-01T18:00:00.000Z");
});

test("loadDotEnv parses .env, skips blank keys, and preserves shell overrides", async t => {
  const dir = await mkdtemp(join(tmpdir(), "scheduler-env-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, ".env");
  await writeFile(file, "# comment\nCLOUDFLARE_API_TOKEN=from_file\nGITHUB_DISPATCH_TOKEN=\nEXTRA='quoted'\n");

  const loaded = await loadDotEnv(file, { CLOUDFLARE_API_TOKEN: "from_shell" });
  assert.equal(loaded.CLOUDFLARE_API_TOKEN, "from_shell");
  assert.equal(loaded.GITHUB_DISPATCH_TOKEN, undefined);
  assert.equal(loaded.EXTRA, "quoted");

  const fromFile = await loadDotEnv(file, {});
  assert.equal(fromFile.CLOUDFLARE_API_TOKEN, "from_file");

  const missing = await loadDotEnv(join(dir, "missing.env"), { KEEP: "yes" });
  assert.deepEqual(missing, { KEEP: "yes" });
});

test("wranglerEnv strips GITHUB_DISPATCH_TOKEN and disables Wrangler telemetry", () => {
  const child = wranglerEnv({
    CLOUDFLARE_API_TOKEN: "cf_tok",
    GITHUB_DISPATCH_TOKEN: "gh_secret",
  });
  assert.equal(child.CLOUDFLARE_API_TOKEN, "cf_tok");
  assert.equal("GITHUB_DISPATCH_TOKEN" in child, false);
  assert.equal(child.WRANGLER_SEND_METRICS, "false");
});
