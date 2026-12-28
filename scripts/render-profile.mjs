import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import palettes from "../config/palettes.json" with { type: "json" };
import tracks from "../config/tracks.json" with { type: "json" };
import { phases, resolvePhase } from "./lib/daylight.mjs";
import { nextWeatherState, resolveWeather } from "./lib/weather.mjs";
import { loadScene, renderHeader } from "./lib/render-header.mjs";
import { renderMusicPlayer } from "./lib/render-music-player.mjs";
import { renderFooter } from "./lib/render-footer.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

export function rotationIndex(date, count) {
  if (!Number.isInteger(count) || count < 1) throw new Error("Rotation requires at least one track");
  const day = Math.floor(date.getTime() / 86_400_000);
  return ((day % count) + count) % count;
}

export function parseDate(value) {
  if (value === undefined) return new Date();
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Expected --date=YYYY-MM-DD with a valid UTC calendar date");
  }
  return date;
}

async function loadState(file, warn) {
  if (!file) return {};
  try {
    return JSON.parse(await readFile(file, "utf8")) ?? {};
  } catch (error) {
    if (error.code !== "ENOENT") warn(`Ignoring unreadable weather state: ${error.message}`);
    return {};
  }
}

export async function renderProfile({
  outputDir = resolve(root, "generated/designs"),
  now = new Date(),
  date = now,
  phase: phaseOverride,
  weather = "auto",
  stateFile = weather === "auto" ? resolve(outputDir, ".weather.json") : null,
  warn = console.warn,
  ...weatherOptions
} = {}) {
  const previous = await loadState(stateFile, warn);
  const { reading, daily, timeZone, ...conditions } = await resolveWeather({ ...weatherOptions, previous, weather, warn });
  const phase = resolvePhase({ override: phaseOverride, now, scene: conditions.scene, daily, timeZone });
  const lighting = phases[phase];
  const track = tracks[rotationIndex(date, tracks.length)];
  const image = await loadScene(conditions.scene ?? conditions.world, lighting.mode, undefined, warn);
  await mkdir(outputDir, { recursive: true });
  for (const theme of ["dark", "light"]) {
    const state = { ...conditions, phase, lighting, theme, palette: palettes[conditions.weather][theme] };
    const files = {
      "profile-header": renderHeader(state, image),
      "daily-rotation": renderMusicPlayer(state, track),
      "profile-footer": renderFooter(state),
    };
    await Promise.all(Object.entries(files).map(([name, content]) =>
      writeFile(resolve(outputDir, `${name}-${theme}.svg`), content)
    ));
  }
  if (stateFile) {
    // A manual scene counts as displayed, but is never a weather observation.
    const state = nextWeatherState(previous, conditions.weather, reading);
    await mkdir(dirname(stateFile), { recursive: true });
    await writeFile(`${stateFile}.tmp`, JSON.stringify(state, null, 2) + "\n");
    await rename(`${stateFile}.tmp`, stateFile);
  }
  return { ...conditions, phase, track };
}

async function main() {
  const { values } = parseArgs({
    options: {
      "output-dir": { type: "string" },
      "state-file": { type: "string" },
      date: { type: "string" },
      phase: { type: "string" },
      weather: { type: "string", default: "auto" },
      station: { type: "string" },
      temp: { type: "string" },
    },
  });
  const date = parseDate(values.date);
  const { station, weather, world, temp, track, phase } = await renderProfile({
    outputDir: values["output-dir"], stateFile: values["state-file"], date,
    weather: values.weather, station: values.station, temp: values.temp, phase: values.phase,
  });
  const label = [station, phase, world, weather, temp == null ? null : `${temp}°C`].filter(Boolean).join(" / ");
  console.log(`${date.toISOString().slice(0, 10)}: ${label} | ${track.track} - ${track.artist}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
