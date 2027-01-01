import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const workerDir = resolve(root, "worker");
const defaultEnvFile = resolve(root, ".env");

export async function loadDotEnv(file = defaultEnvFile, baseEnv = process.env) {
  let parsed = {};
  try {
    parsed = parseEnv(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const merged = { ...baseEnv };
  for (const [key, value] of Object.entries(parsed)) {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!merged[key] && trimmed) merged[key] = trimmed;
  }
  return merged;
}

export function wranglerEnv(env) {
  const clean = { ...env, WRANGLER_SEND_METRICS: "false" };
  delete clean.GITHUB_DISPATCH_TOKEN;
  return clean;
}

function runWrangler(args, env, { input } = {}) {
  const result = spawnSync("npx", ["--yes", "wrangler", ...args], {
    cwd: workerDir,
    env: wranglerEnv(env),
    input,
    stdio: input === undefined ? "inherit" : ["pipe", "inherit", "inherit"],
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`wrangler ${args[0]} exited with status ${result.status}`);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/deploy-scheduler.mjs [options]

Deploys worker/ to Cloudflare Workers using credentials from .env.

Options:
  --dry-run       Bundle and validate worker/ locally without deploying
  --secret-only   Upload GITHUB_DISPATCH_TOKEN secret without redeploying code
  --tail          Stream live Worker logs via wrangler tail
  --env-file=PATH Path to .env file (default: .env)
  -h, --help      Show this help message`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean", default: false },
      "secret-only": { type: "boolean", default: false },
      tail: { type: "boolean", default: false },
      "env-file": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    printHelp();
    return;
  }

  const envFile = values["env-file"] ? resolve(values["env-file"]) : defaultEnvFile;
  const env = await loadDotEnv(envFile);

  if (values["dry-run"]) {
    runWrangler(["deploy", "--dry-run"], env);
    return;
  }

  if (!env.CLOUDFLARE_API_TOKEN) {
    throw new Error(
      `Missing CLOUDFLARE_API_TOKEN. Add it to ${envFile} (see .env.example) and try again.`
    );
  }

  if (values.tail) {
    runWrangler(["tail"], env);
    return;
  }

  if (values["secret-only"]) {
    if (!env.GITHUB_DISPATCH_TOKEN) {
      throw new Error(
        `Missing GITHUB_DISPATCH_TOKEN. Add a fine-grained GitHub PAT (Actions: Read and write) to ${envFile}.`
      );
    }
    runWrangler(["secret", "put", "GITHUB_DISPATCH_TOKEN"], env, {
      input: `${env.GITHUB_DISPATCH_TOKEN}\n`,
    });
    return;
  }

  runWrangler(["deploy"], env);

  if (env.GITHUB_DISPATCH_TOKEN) {
    console.log("\nSyncing GITHUB_DISPATCH_TOKEN secret to Cloudflare Worker...");
    runWrangler(["secret", "put", "GITHUB_DISPATCH_TOKEN"], env, {
      input: `${env.GITHUB_DISPATCH_TOKEN}\n`,
    });
  } else {
    console.log(
      "\nWorker deployed, but GITHUB_DISPATCH_TOKEN is empty in .env.\n" +
      "Add a fine-grained GitHub PAT (Idanbot/Idanbot -> Actions: Read and write) to .env,\n" +
      "then run: node scripts/deploy-scheduler.mjs --secret-only"
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
