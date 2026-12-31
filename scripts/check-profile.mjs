import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import stations from "../config/stations.json" with { type: "json" };
import tracks from "../config/tracks.json" with { type: "json" };
import palettes from "../config/palettes.json" with { type: "json" };
import { recordArt, renderMusicPlayer } from "./lib/render-music-player.mjs";
import { worlds } from "./lib/weather.mjs";
import { phases, seasons } from "./lib/daylight.mjs";
import { renderProfile } from "./render-profile.mjs";

const dir = await mkdtemp(join(tmpdir(), "profile-visual-"));
try {
  const cases = {};
  const effects = Object.keys(worlds);
  const times = Object.keys(phases);
  const now = new Date("2026-12-29T12:11:00Z");
  const hour = Math.floor(+now / 3_600_000) * 3600;
  const hourly = {
    time: Array.from({ length: 12 }, (_, i) => hour + i * 3600),
    temperature_2m: [-6, -4, -2, -1, 0, 2, 2, 1, 0, 0, -1, -1],
    precipitation_probability: [0, 0, 15, 20, 60, 95, 100, 98, 75, 20, 10, 0],
    wind_speed_10m: [8, 12, 15, 19, 26, 31, 28, 22, 18, 14, 11, 9],
    relative_humidity_2m: [62, 64, 68, 74, 82, 91, 94, 89, 83, 76, 70, 68],
    surface_pressure: [1018, 1017, 1016, 1014, 1012, 1010, 1011, 1013, 1015, 1016, 1017, 1018],
  };
  const codes = { clear: 0, partly_cloudy: 2, fog: 45, rain: 61, thunderstorm: 95, snow: 71 };
  const samples = Math.max(stations.length, effects.length, times.length, seasons.length);
  for (let i = 0; i < samples; i++) {
    const phase = times[i % times.length];
    const season = seasons[i % seasons.length];
    const weather = effects[i % effects.length];
    const station = stations[i % stations.length].scene;
    await renderProfile({
      outputDir: dir, station, season, phase, now, stateFile: null, date: new Date(i * 86_400_000),
      fetchImpl: async () => Response.json({
        current: { temperature_2m: -12, weather_code: codes[weather], wind_speed_10m: 28, relative_humidity_2m: 84 }, hourly,
        daily: { sunrise: [hour - 3600], sunset: [hour + 3600] },
      }),
    });
    for (const name of await readdir(dir)) {
      cases[`${station}/${season}/${phase}/${weather}/${name}`] = await readFile(join(dir, name), "utf8");
    }
  }
  for (let i = samples; i < tracks.length; i++) {
    const cover = await recordArt(tracks[i]);
    for (const theme of ["dark", "light"]) {
      cases[`player/${i}/${theme}`] = renderMusicPlayer(
        { palette: palettes.clear[theme] }, tracks[i], cover
      );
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
  const count = Object.keys(cases).length;
  if (result !== `PASS ${count}`) throw new Error(result || "Visual checks did not finish");
  console.log(`All ${count} SVGs passed browser rendering, text bounds and window mask checks.`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
