import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import palettes from "../config/palettes.json" with { type: "json" };
import tracks from "../config/tracks.json" with { type: "json" };
import { phases, stationTime } from "./lib/daylight.mjs";
import { drawTrack } from "./lib/rotation.mjs";
import { randomSequence } from "./lib/svg.mjs";
import { nextWeatherState, resolveWeather } from "./lib/weather.mjs";
import { loadScene, renderHeader } from "./lib/render-header.mjs";
import { listeningPage, recordArt, renderMusicPlayer } from "./lib/render-music-player.mjs";
import { renderFooter } from "./lib/render-footer.mjs";
import { renderStackRack } from "./lib/render-stack-rack.mjs";
import { fetchGitHubActivity } from "./lib/github-stats.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

// All three cron attempts share one slot, based on real start time rather than queue time.
export function publicationSlot(now) {
  const offset = 11 * 60_000;
  const span = 2 * 3600_000;
  return new Date(Math.floor((+now - offset) / span) * span + offset).toISOString();
}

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
  date,
  phase: phaseOverride,
  season,
  scheduled = false,
  weather = "auto",
  stateFile = weather === "auto" ? resolve(outputDir, ".weather.json") : null,
  github: fetchGitHub = false,
  warn = console.warn,
  ...weatherOptions
} = {}) {
  const previous = await loadState(stateFile, warn);
  const slot = publicationSlot(now);
  if (scheduled && previous.lastSuccessSlot === slot) return { skipped: true, slot };
  const { reading, daily, timeZone, ...conditions } = await resolveWeather({ ...weatherOptions, previous, weather, warn, now });
  const clock = stationTime({ override: phaseOverride, now, scene: conditions.scene, daily, timeZone, season });
  const { phase } = clock;
  // The dedicated panoramas already contain their own horizon, shadows and highlights.
  const painted = conditions.scene && ["sunrise", "dusk"].includes(phase);
  const lighting = painted
    ? { ...phases[phase], mode: phase === "dusk" ? "dark" : "light", curves: null, painted: true }
    : phases[phase];
  let rotation = previous.rotation;
  let track;
  if (date) {
    // Explicit catalog previews don't consume a shuffle draw.
    track = tracks[rotationIndex(date, tracks.length)];
  } else {
    // Carry the last daily track into the first bag when upgrading existing state.
    if (!rotation && Number.isFinite(Date.parse(previous.lastSuccessSlot))) {
      const index = rotationIndex(new Date(previous.lastSuccessSlot), tracks.length);
      rotation = { slot: previous.lastSuccessSlot, played: [tracks[index].appleId] };
    }
    // Stateless previews are repeatable; published rotations use a random draw.
    const pick = stateFile ? undefined : randomSequence(Date.parse(slot));
    rotation = drawTrack(tracks, rotation, slot, pick);
    track = tracks.find(item => item.appleId === rotation.played.at(-1));
  }
  const github = fetchGitHub
    ? await fetchGitHubActivity({ fetchImpl: weatherOptions.fetchImpl, warn })
    : { projects: undefined, commits: [] };
  const cover = await recordArt(track);
  const image = await loadScene(conditions.scene ?? conditions.world, lighting.mode, undefined, warn, clock);
  await mkdir(outputDir, { recursive: true });
  for (const theme of ["dark", "light"]) {
    const state = {
      ...conditions, clock, phase, lighting, theme, track, github,
      palette: palettes[conditions.weather][theme],
    };
    const files = {
      "profile-header": renderHeader(state, image),
      "profile-stack": renderStackRack(state, github),
      "daily-rotation": renderMusicPlayer(state, track, cover),
      "profile-footer": renderFooter(state),
    };
    await Promise.all(Object.entries(files).map(([name, content]) =>
      writeFile(resolve(outputDir, `${name}-${theme}.svg`), content)
    ));
  }
  if (stateFile) {
    // A manual scene counts as displayed, but is never a weather observation.
    const state = nextWeatherState(previous, conditions.weather, reading);
    // A weather fallback can be published and retried in the same music slot.
    state.rotation = rotation;
    // A cached/clear fallback is publishable, but let the next attempt seek a live reading.
    state.lastSuccessSlot = reading ? slot : previous.lastSuccessSlot;
    await mkdir(dirname(stateFile), { recursive: true });
    await writeFile(`${stateFile}.tmp`, JSON.stringify(state, null, 2) + "\n");
    await rename(`${stateFile}.tmp`, stateFile);
  }
  return { ...conditions, phase, clock, track };
}

async function main() {
  const { values } = parseArgs({
    options: {
      "output-dir": { type: "string" },
      "state-file": { type: "string" },
      "song-page": { type: "string" },
      scheduled: { type: "boolean" },
      github: { type: "boolean" },
      date: { type: "string" },
      at: { type: "string" },
      phase: { type: "string" },
      season: { type: "string" },
      weather: { type: "string", default: "auto" },
      station: { type: "string" },
      temp: { type: "string" },
    },
  });
  const now = values.at === undefined ? new Date() : new Date(values.at);
  if (!Number.isFinite(+now)) throw new Error("Expected --at to be a valid date and time");
  const date = values.date === undefined ? undefined : parseDate(values.date);
  const result = await renderProfile({
    now,
    scheduled: values.scheduled,
    github: values.github,
    season: values.season,
    outputDir: values["output-dir"], stateFile: values["state-file"], date,
    weather: values.weather, station: values.station, temp: values.temp, phase: values.phase,
  });
  if (result.skipped) {
    console.log(`Already published for ${result.slot}; skipping scheduled retry.`);
    return;
  }
  const { station, weather, world, temp, track, phase } = result;
  if (values["song-page"]) await writeFile(values["song-page"], listeningPage(track));
  const label = [station, phase, world, weather, temp == null ? null : `${temp}°C`].filter(Boolean).join(" / ");
  console.log(`${(date ?? now).toISOString().slice(0, 10)}: ${label} | ${track.track} - ${track.artist}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
