import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import stations from "../config/stations.json" with { type: "json" };
import { worlds } from "./lib/weather.mjs";
import { phases } from "./lib/daylight.mjs";
import { renderProfile } from "./render-profile.mjs";

const dir = await mkdtemp(join(tmpdir(), "profile-visual-"));
try {
  const cases = {};
  const effects = Object.keys(worlds);
  const times = Object.keys(phases);
  const samples = Math.max(stations.length, effects.length, times.length);
  for (let i = 0; i < samples; i++) {
    const phase = times[i % times.length];
    const weather = effects[i % effects.length];
    const station = stations[i % stations.length].scene;
    await renderProfile({ outputDir: dir, weather, station, phase, temp: -12, date: new Date("1970-01-04") });
    for (const name of await readdir(dir)) {
      cases[`${station}/${phase}/${weather}/${name}`] = await readFile(join(dir, name), "utf8");
    }
  }
  const page = await readFile(new URL("../test/visual.html", import.meta.url), "utf8");
  const file = join(dir, "check.html");
  const data = JSON.stringify(cases).replaceAll("<", "\\u003c");
  await writeFile(file, page.replace("/* cases */", () => data));

  const args = ["--headless", "--dump-dom", "--virtual-time-budget=30000", `--user-data-dir=${dir}/chrome`];
  if (process.argv.includes("--no-sandbox")) args.push("--no-sandbox");
  args.push(pathToFileURL(file).href);
  const { stdout } = await promisify(execFile)(process.env.CHROME_BIN || "google-chrome", args, {
    timeout: 60_000, maxBuffer: 16 * 1024 * 1024,
  });
  const result = stdout.match(/<body>([^<]*)<\/body>/)?.[1];
  const count = samples * 6;
  if (result !== `PASS ${count}`) throw new Error(result || "Visual checks did not finish");
  console.log(`All ${count} SVGs passed browser rendering, text bounds and window mask checks.`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
