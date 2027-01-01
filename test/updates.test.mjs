import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import stations from "../config/stations.json" with { type: "json" };
import tracks from "../config/tracks.json" with { type: "json" };
import { phases, seasons, stationTime } from "../scripts/lib/daylight.mjs";
import { landscape } from "../scripts/lib/landscape.mjs";
import { loadScene } from "../scripts/lib/render-header.mjs";
import { listeningPage, recordArt } from "../scripts/lib/render-music-player.mjs";
import { drawTrack } from "../scripts/lib/rotation.mjs";
import { resolveWeather } from "../scripts/lib/weather.mjs";
import { formatRunSummary, renderProfile, publicationSlot } from "../scripts/render-profile.mjs";

async function tempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), "rotation-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

const now = new Date("2026-12-29T08:05:00Z");
const current = () => Response.json({ current: { weather_code: 1, temperature_2m: 10 } });
const down = () => new Response(null, { status: 503 });
const offline = { now, env: {}, warn() {}, sleep() {} };

test("scheduled retries rotate at most once per UTC hour, but manual runs still work", async t => {
  const options = { ...offline, scheduled: true, outputDir: await tempDir(t) };
  assert.equal(publicationSlot(new Date("2026-12-29T23:59:59Z")), "2026-12-29T23:00:00.000Z");
  assert.equal(publicationSlot(new Date("2026-12-30T00:00:00Z")), "2026-12-30T00:00:00.000Z");
  let count = 0;
  const run = (minutes, scheduled = true) => renderProfile({
    ...options, scheduled, now: new Date(+now + minutes * 60000),
    fetchImpl: async () => { count++; return current(); },
  });
  await run(0);
  for (const minute of [15, 30, 54]) assert.equal((await run(minute)).skipped, true);
  assert.equal(count, 1);
  const next = await run(60);
  const manual = await run(65, false);
  assert.equal(manual.track, next.track);
  assert.equal(count, 3);
});

test("a weather retry can recover without consuming a second song", async t => {
  const options = { ...offline, scheduled: true, outputDir: await tempDir(t) };
  const fallback = await renderProfile({ ...options, fetchImpl: down });
  const recovered = await renderProfile({ ...options, fetchImpl: current });
  assert.equal(recovered.station, "Sapporo");
  assert.equal(recovered.track, fallback.track);
  const state = JSON.parse(await readFile(join(options.outputDir, ".weather.json")));
  assert.deepEqual(state.rotation.played, [fallback.track.appleId]);
});

test("each shuffle bag plays every track once and never repeats across the refill", () => {
  const ids = new Set(tracks.map(t => t.appleId));
  let rotation;
  let last;
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let i = 0; i < tracks.length; i++) {
      const slot = publicationSlot(new Date(+now + (cycle * tracks.length + i) * 3600_000));
      rotation = drawTrack(tracks, rotation, slot);
      assert.equal(rotation.played.length, i + 1);
      assert.notEqual(rotation.played.at(-1), last);
      last = rotation.played.at(-1);
      assert.deepEqual(drawTrack(tracks, rotation, slot, assert.fail), rotation);
    }
    assert.deepEqual(new Set(rotation.played), ids);
  }
});

test("a refill only excludes the last song from its first draw", () => {
  const [a, b] = tracks;
  const full = { slot: "before", played: [b.appleId, a.appleId] };
  const next = drawTrack([a, b], full, "next", () => 0);
  assert.deepEqual(next.played, [b.appleId]);
  assert.deepEqual(drawTrack([a, b], next, "later").played, [b.appleId, a.appleId]);
  assert.deepEqual(drawTrack([a], full, "next").played, [a.appleId]);
  assert.throws(() => drawTrack([], full, "next"), /at least one track/);
});

test("shuffle history follows IDs when the catalog changes and tolerates invalid state", () => {
  const [a, b, c] = tracks;
  const previous = { slot: "before", played: [a.appleId, b.appleId] };
  assert.deepEqual(drawTrack([c, a], previous, "next").played, [a.appleId, c.appleId]);
  assert.deepEqual(drawTrack([c], { played: "broken" }, "next").played, [c.appleId]);
});

test("old state migrates once, missed slots draw once, and date previews leave the bag alone", async t => {
  const outputDir = await tempDir(t);
  const stateFile = join(outputDir, "weather.json");
  const options = { ...offline, outputDir, stateFile, fetchImpl: current };
  const readRotation = async () => JSON.parse(await readFile(stateFile)).rotation;
  const slot = publicationSlot(now);
  await writeFile(stateFile, JSON.stringify({ lastSuccessSlot: slot }));
  const daily = await renderProfile({ ...options, date: now });
  const migrated = await renderProfile(options);
  assert.equal(migrated.track, daily.track);
  assert.deepEqual(await readRotation(), { slot, played: [daily.track.appleId] });
  const later = new Date(+now + 12 * 3600_000);
  const next = await renderProfile({ ...options, scheduled: true, now: later });
  assert.notEqual(next.track, migrated.track);
  const rotation = await readRotation();
  assert.deepEqual(rotation.played, [daily.track.appleId, next.track.appleId]);
  assert.equal(rotation.slot, publicationSlot(later));
  await renderProfile({ ...options, now: later, date: new Date(0) });
  assert.deepEqual(await readRotation(), rotation);
  assert.equal((await renderProfile({ ...options, now: later })).track, next.track);
});

test("transient failures respect short Retry-After before recovering from the primary", async () => {
  const delays = [];
  let calls = 0;
  const result = await resolveWeather({
    ...offline, sleep: ms => delays.push(ms),
    fetchImpl: async () => {
      calls++;
      if (calls === 1) throw new DOMException("Timed out", "TimeoutError");
      if (calls === 2) return new Response(null, { status: 429, headers: { "Retry-After": "2" } });
      return current();
    },
  });
  assert.deepEqual(delays, [500, 2000]);
  assert.equal(result.weather, "clear");
  assert.equal(calls, 3);
});

function met(time = "2026-12-29T08:00:00Z") {
  return Response.json({ properties: { timeseries: [{
    time, data: {
      instant: { details: { air_temperature: 8.3, wind_speed: 4.5, relative_humidity: 76, air_pressure_at_sea_level: 1012 } },
      next_1_hours: { summary: { symbol_code: "lightrainshowersandthunder_day" }, details: { precipitation_amount: 1.6 } },
    },
  }] } });
}

test("bounded failures use one keyless MET forecast for the next eligible station", async () => {
  for (const [status, attempts] of [[503, 3], [403, 1], [429, 1]]) {
    const requests = [];
    const result = await resolveWeather({
      ...offline, previous: { recent: ["Sapporo"] },
      fetchImpl: async (url, options) => {
        requests.push({ url, options });
        return url.hostname === "api.met.no" ? met() : new Response(null, {
          status, headers: status === 429 ? { "Retry-After": "60" } : {},
        });
      },
    });
    assert.equal(requests.length, attempts + 1);
    const { url, options } = requests.at(-1);
    assert.equal(url.hostname, "api.met.no");
    assert.deepEqual(Object.fromEntries(url.searchParams), { lat: "32.0853", lon: "34.7818" });
    assert.match(options.headers["User-Agent"], /github.com\/Idanbot/);
    assert.equal(result.station, "Tel Aviv");
    assert.equal(result.weather, "thunderstorm");
    assert.equal(result.temp, 8.3);
    assert.equal(result.wind, 16.2);
    assert.equal(result.humidity, 76);
    assert.equal(result.forecast[0].rain, 60);
    assert.equal(result.provider, "MET Norway");
  }
});

test("stale backup forecasts never supersede the last good reading", async () => {
  const result = await resolveWeather({
    ...offline, previous: { lastGood: { station: "Dubai", weather: "fog", temp: 19 } },
    fetchImpl: async url => url.hostname === "api.met.no" ? met("2026-12-28T03:00:00Z") : down(),
  });
  assert.equal(result.cached, true);
  assert.equal(result.station, "Dubai");
});

test("telemetry uses the station forecast and sunset in local time", async t => {
  const outputDir = await tempDir(t);
  const times = Array.from({ length: 24 }, (_, i) => Date.parse("2026-12-29T00:00:00Z") / 1000 + i * 3600);
  const result = await renderProfile({
    ...offline, outputDir, station: "kyoto",
    fetchImpl: async () => Response.json({
      current: { weather_code: 0, temperature_2m: 12 },
      daily: { sunrise: [times[0] - 7200], sunset: [times[8] - 480] },
      hourly: { time: times, temperature_2m: times.map((_, i) => i + .5), precipitation_probability: times.map((_, i) => i) },
    }),
  });
  assert.equal(result.forecast.length, 12);
  const header = await readFile(join(outputDir, "profile-header-dark.svg"), "utf8");
  assert.match(header, /8\.5°C/);
  assert.match(header, /8%<\/text>/);
  assert.match(header, /class="history"/);
  assert.ok(header.match(/class="sample"/g).length >= 12);
  const footer = await readFile(join(outputDir, "profile-footer-light.svg"), "utf8");
  assert.match(footer, /KYOTO \/ JP/);
  assert.match(footer, /SUNSET 16:52 · LOCAL 17:05 · 12°C/);
});

test("high-latitude clear nights show aurora while Davos keeps a clear alpine sky", async t => {
  const outputDir = await tempDir(t);
  for (const [station, expected] of [["torshavn", true], ["ushuaia", true], ["davos", false]]) {
    await renderProfile({ outputDir, station, weather: "clear", phase: "night", now, stateFile: null });
    const footer = await readFile(join(outputDir, "profile-footer-dark.svg"), "utf8");
    assert.equal(footer.includes('id="aurora"'), expected, station);
  }
});

test("seasons follow local dates and reverse south of the equator", () => {
  const boundary = new Date("2026-02-28T16:30Z");
  assert.equal(stationTime({ now: boundary, scene: "kyoto" }).season, "spring");
  assert.equal(stationTime({ now: boundary, scene: "new-york" }).season, "winter");
  assert.equal(stationTime({ now, scene: "ushuaia" }).season, "summer");
  assert.equal(stationTime({ now: new Date("2026-06-28"), scene: "ushuaia" }).season, "winter");
  assert.throws(() => stationTime({ now, season: "../bad" }), /--season/);
});

test("landmark animations have valid coordinates in every season and phase", () => {
  for (const { scene } of stations) {
    for (const season of seasons) {
      for (const [phase, lighting] of Object.entries(phases)) {
        const layer = landscape({ scene, clock: { season }, phase, lighting });
        assert.doesNotMatch(layer, /undefined|NaN|Infinity/, `${scene}/${season}/${phase}`);
      }
    }
  }
});

test("every station has four distinct window panoramas per season plus shared room layers", async () => {
  for (const mode of ["dark", "light"]) {
    const room = await readFile(new URL(`../assets/scenes/room-${mode}.webp`, import.meta.url));
    assert.ok(room.length < 200_000, `room-${mode}.webp`);
  }
  const views = { daylight: "light", night: "dark", sunrise: "sunrise", dusk: "dusk" };
  const seen = new Set();
  for (const { scene } of stations) {
    for (const season of seasons) {
      for (const [phase, view] of Object.entries(views)) {
        const name = `${scene}-${season}-${view}.webp`;
        const image = await readFile(new URL(`../assets/scenes/${name}`, import.meta.url));
        assert.ok(image.length < 200_000, name);
        const digest = createHash("sha256").update(image).digest("hex");
        assert.ok(!seen.has(digest), `Duplicate artwork: ${name}`);
        seen.add(digest);
        const mode = phase === "night" || phase === "dusk" ? "dark" : "light";
        const loaded = await loadScene(scene, mode, undefined, assert.fail, { phase, season });
        assert.equal(loaded.panorama, `data:image/webp;base64,${image.toString("base64")}`, name);
        assert.match(loaded.room, /^data:image\/webp;base64,UklGR/, name);
      }
    }
  }
});

test("every track has a distinct local cover and the listening page points to the same track", async () => {
  assert.equal(new Set(tracks.map(t => t.appleId)).size, 30);
  assert.equal(new Set(tracks.map(t => t.spotifyId)).size, tracks.length);
  for (const track of tracks) {
    const image = await recordArt(track);
    assert.match(image, /^data:image\/webp;base64,UklGR/);
    const page = listeningPage(track);
    assert.match(track.spotifyId, /^[A-Za-z0-9]{22}$/);
    const spotify = `https://open.spotify.com/track/${track.spotifyId}`;
    assert.ok(page.includes(`(./designs/daily-rotation-dark.svg)](${spotify})`));
    assert.ok(page.includes(`[**${track.track}**](${spotify}) · ${track.artist}`));
    assert.ok(page.includes(`[Listen on Spotify](${spotify})`));
    assert.ok(!page.includes("open.spotify.com/search"));
    assert.ok(page.includes(`https://music.apple.com/us/song/${track.appleId}`));
  }
});

test("run summary reports old vs new values for updated, fallback and skipped runs", () => {
  const [oldTrack, newTrack] = tracks;
  const previous = {
    lastWeather: "partly_cloudy",
    lastGood: { station: "Davos", weather: "partly_cloudy", temp: -2.5 },
    rotation: { slot: "2027-01-01T19:00:00.000Z", played: [oldTrack.appleId] },
    lastSuccessSlot: "2027-01-01T19:00:00.000Z",
  };
  const updated = formatRunSummary(previous, {
    station: "Tel Aviv", phase: "night", weather: "clear", temp: 11.2,
    track: newTrack, slot: "2027-01-01T20:00:00.000Z",
  });
  assert.match(updated, /\| \*\*Station\*\* \| Davos \| \*\*Tel Aviv\*\* \(night\) \|/);
  assert.match(updated, /\| \*\*Weather\*\* \| partly cloudy · -2\.5°C \| \*\*clear · 11\.2°C\*\* \|/);
  assert.match(updated, new RegExp(`${oldTrack.track}.*${newTrack.track}`));
  assert.match(updated, /`2027-01-01 19:00 UTC` \| `2027-01-01 20:00 UTC`/);

  const cached = formatRunSummary(previous, {
    station: "Davos", phase: "night", weather: "partly_cloudy", temp: -2.5,
    cached: true, track: oldTrack, slot: "2027-01-01T20:00:00.000Z",
  });
  assert.match(cached, /Cached reading reused/);

  const skipped = formatRunSummary(previous, {
    skipped: true, slot: "2027-01-01T19:00:00.000Z",
  });
  assert.match(skipped, /Daily profile — skipped/);
  assert.match(skipped, /Already published for `2027-01-01 19:00 UTC` \(\*\*Davos\*\*/);
});
