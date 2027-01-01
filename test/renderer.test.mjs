import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import palettes from "../config/palettes.json" with { type: "json" };
import stations from "../config/stations.json" with { type: "json" };
import tracks from "../config/tracks.json" with { type: "json" };
import { parseDate, renderProfile, rotationIndex } from "../scripts/render-profile.mjs";
import { loadScene } from "../scripts/lib/render-header.mjs";
import { phases, resolvePhase } from "../scripts/lib/daylight.mjs";
import { fitTitle, renderMusicPlayer } from "../scripts/lib/render-music-player.mjs";
import { escapeXml } from "../scripts/lib/svg.mjs";
import { resolveWeather, weatherFromCode, worlds } from "../scripts/lib/weather.mjs";

const themes = ["dark", "light"];
const scenes = fileURLToPath(new URL("../assets/scenes/", import.meta.url));
const cli = fileURLToPath(new URL("../scripts/render-profile.mjs", import.meta.url));

async function tempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), "profile-"));
  t.after(() => rm(dir, { force: true, recursive: true }));
  return dir;
}

test("explicit date previews index the catalog by UTC day", () => {
  assert.equal(rotationIndex(new Date("1970-01-01T23:59:59Z"), 3), 0);
  assert.equal(rotationIndex(parseDate("1970-01-02"), 3), 1);
  assert.equal(rotationIndex(parseDate("1970-01-04"), 3), 0);
  assert.equal(rotationIndex(parseDate("1969-12-31"), 3), 2);
  assert.throws(() => rotationIndex(new Date(), 0), /at least one track/);
  for (const bad of ["2026-1-2", "2025-02-29", "2026-04-31", "today"]) {
    assert.throws(() => parseDate(bad), /YYYY-MM-DD/);
  }
});

test("the player escapes metadata and fits the OLED without shortening today's catalog", () => {
  assert.equal(escapeXml(`A & <B> "'`), "A &amp; &lt;B&gt; &quot;&apos;");
  for (const { track } of tracks) assert.equal(fitTitle(track).title, track);
  const fitted = fitTitle("W".repeat(70));
  assert.equal(fitted.size, 18);
  assert.ok(fitted.title.length <= 46 && fitted.title.endsWith("..."));
  const player = renderMusicPlayer({ weather: "clear", palette: palettes.clear.dark }, {
    track: "<script>", artist: "A & B",
  });
  assert.ok(player.includes("&lt;script&gt;") && player.includes("A &amp; B"));
  assert.ok(!player.includes("null") && !player.includes("°C"));
});

test("WMO ranges select the correct weather and world", () => {
  const range = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i);
  const cases = [
    ["clear", "coastal", [0, 1]],
    ["partly_cloudy", "coastal", [2, 3]],
    ["fog", "city", [45, 48]],
    ["rain", "city", [...range(51, 67), 80, 81, 82]],
    ["thunderstorm", "city", [95, 96, 99]],
    ["snow", "alpine", [...range(71, 77), 85, 86]],
  ];
  for (const [state, world, codes] of cases) {
    assert.equal(worlds[state], world);
    for (const code of codes) assert.equal(weatherFromCode(code), state);
  }
  for (const code of [null, "1", 4, 50, 68, 77.5, 97]) assert.equal(weatherFromCode(code), null);
});

test("fallback uses the station clock at every boundary, including midnight and DST", () => {
  const starts = ["night", "dawn", "sunrise", "daylight", "dusk", "twilight", "evening", "night"];
  for (const [date, offset] of [["2026-01-10", "-05:00"], ["2026-07-10", "-04:00"]]) {
    for (const [i, hour] of ["00", "04", "06", "08", "16", "18", "20", "22"].entries()) {
      const now = new Date(`${date}T${hour}:00:00${offset}`);
      const at = now => resolvePhase({ now, scene: "new-york", daily: { sunrise: [null], sunset: [null] } });
      assert.equal(at(now), starts[i]);
      assert.equal(at(new Date(+now - 1)), starts.at(i - 1));
    }
  }
  for (const { scene } of stations) assert.ok(resolvePhase({ scene, now: new Date() }));
  assert.throws(() => resolvePhase({ override: "invalid" }), /--phase/);
});

const epoch = iso => Date.parse(iso) / 1000;

test("solar windows use absolute instants, including evening after local midnight", () => {
  const daily = {
    sunrise: [epoch("2026-06-20T03:40Z"), epoch("2026-06-21T03:41Z")],
    sunset: [epoch("2026-06-20T22:25Z"), epoch("2026-06-21T22:26Z")],
  };
  const phase = time => resolvePhase({ daily, scene: "torshavn", now: new Date("2026-06-21T" + time + "Z") });
  for (const [time, expected] of Object.entries({
    "00:24": "twilight", "00:25": "evening", "01:41": "dawn", "03:41": "sunrise",
    "05:41": "daylight", "20:26": "dusk", "22:26": "twilight",
  })) assert.equal(phase(time), expected, time);
  const now = new Date("2026-12-21T03:42Z");
  assert.equal(resolvePhase({ daily, scene: "torshavn", now }), "night");
});

test("the chosen station supplies its own sun times, independent of the track date", async (t) => {
  const options = {
    outputDir: await tempDir(t), env: {}, date: parseDate("1970-01-01"),
    now: new Date("2026-12-21T11:45Z"),
    fetchImpl: async () => Response.json([
      { location_id: 9, current: { weather_code: 61 }, daily: {
        sunrise: [epoch("2026-12-21T12:15Z")], sunset: [epoch("2026-12-21T21:33Z")],
      } },
      { location_id: 7, current: { weather_code: 0 }, daily: {
        sunrise: [epoch("2026-12-20T22:00Z")], sunset: [epoch("2026-12-21T07:45Z")],
      } },
    ]),
  };
  const first = await renderProfile(options);
  assert.equal(first.station, "New York");
  assert.equal(first.phase, "dawn");
  const next = await renderProfile(options);
  assert.equal(next.station, "Kyoto");
  assert.equal(next.phase, "night");
  assert.equal(first.track, next.track);
  const cached = await renderProfile({ ...options, fetchImpl: async () => readings(null), warn() {}, sleep() {} });
  assert.equal(cached.phase, "evening");
});

test("a pinned city retains its scenery and local fallback without a first reading", async (t) => {
  const result = await renderProfile({
    outputDir: await tempDir(t), now: new Date("2026-12-21T02:11Z"),
    env: { WEATHER_LAT: "32.7940", WEATHER_LON: "34.9896" },
    fetchImpl: async () => new Response(null, { status: 503 }), warn() {}, sleep() {},
  });
  assert.equal(result.station, "Haifa");
  assert.equal(result.phase, "dawn");
});

test("one Open-Meteo reading drives the complete render", async (t) => {
  const calls = [];
  const result = await renderProfile({
    outputDir: await tempDir(t),
    env: { WEATHER_LAT: "0", WEATHER_LON: "-65.5" },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return Response.json({ current: { weather_code: 95, temperature_2m: 17.4 } });
    },
  });
  assert.equal(calls.length, 1);
  const [{ url, options }] = calls;
  assert.equal(url.origin + url.pathname, "https://api.open-meteo.com/v1/forecast");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    latitude: "0", longitude: "-65.5", timezone: "auto",
    current: "weather_code,temperature_2m,wind_speed_10m,relative_humidity_2m",
    daily: "sunrise,sunset", timeformat: "unixtime", past_days: "1", forecast_days: "2",
    hourly: "temperature_2m,precipitation_probability,wind_speed_10m,relative_humidity_2m,surface_pressure",
  });
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(result.weather, "thunderstorm");
  assert.equal(result.temp, 17.4);
});

function readings(...codes) {
  return Response.json(codes.map((weather_code, i) => ({ current: { weather_code, temperature_2m: i + 10 } })));
}

test("one request per slot rotates the stations independently of the shuffle bag", async (t) => {
  const outputDir = await tempDir(t);
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    assert.equal(url.searchParams.get("latitude"), "43.0618,32.0853,46.8027,-54.8019,31.7683,62.0079,32.794,35.0116,25.2048,40.7128");
    assert.equal(url.searchParams.get("longitude"), "141.3545,34.7818,9.836,-68.303,35.2137,-6.79,34.9896,135.7681,55.2708,-74.006");
    return readings(71, 0, 45, 61, 2, 95, 0, 61, 0, 45);
  };
  const env = { WEATHER_LAT: "", WEATHER_LON: "" };
  const expected = ["Sapporo", "Tel Aviv", "Davos", "Ushuaia", "Jerusalem", "Tórshavn", "Haifa", "Kyoto", "Dubai", "New York", "Sapporo"];
  const played = new Set();
  for (const [i, station] of expected.entries()) {
    const now = new Date(i * 3600_000);
    const result = await renderProfile({ outputDir, now, env, fetchImpl });
    assert.equal(result.station, station);
    assert.equal(result.temp, 10 + i % stations.length);
    played.add(result.track.appleId);
    assert.equal(played.size, i + 1);
    assert.equal(calls, i + 1);
  }
});

test("skip unavailable and matching effects, even when WMO codes differ", async () => {
  const previous = { lastWeather: "rain", lastGood: { station: "Sapporo", weather: "rain", temp: 10 } };
  const query = (...codes) => resolveWeather({ previous, env: {}, fetchImpl: async () => readings(...codes) });
  const next = await query(61, 51, null, 80, 3, 95);
  assert.equal(next.station, "Jerusalem");
  assert.equal(next.weather, "partly_cloudy");
  assert.equal(next.temp, 14);
  const same = await query(61, 80, 51, 82, 65, 67);
  assert.equal(same.station, "Tel Aviv");
  assert.equal(same.weather, "rain");
  const onlyChange = await query(85, 51, 80, 82, 61, 61);
  assert.equal(onlyChange.weather, "snow");
});

test("each station keeps its own view, even when the weather suggests another world", async (t) => {
  const outputDir = await tempDir(t);
  for (const { name, scene, country, world } of stations) {
    const weather = world === "alpine" ? "clear" : "snow";
    const sources = new Set();
    for (const [phase, { mode }] of Object.entries(phases)) {
      const result = await renderProfile({ outputDir, station: scene, weather, phase, season: "spring" });
      assert.equal(result.world, world);
      assert.equal(result.station, name);
      const solar = ["sunrise", "dusk"].includes(phase);
      const file = `${scene}-spring-${solar ? phase : mode}.webp`;
      const bytes = await readFile(join(scenes, file));
      assert.ok(bytes.length < 400_000, file);
      for (const theme of themes) {
        const header = await readFile(join(outputDir, `profile-header-${theme}.svg`), "utf8");
        const footer = await readFile(join(outputDir, `profile-footer-${theme}.svg`), "utf8");
        assert.ok(header.includes(bytes.toString("base64")), file);
        if (theme === "dark") sources.add(header);
        assert.ok(header.includes(`${name.toUpperCase()} · ${weather.toUpperCase()}`), file);
        assert.ok(footer.includes(`${name} / ${country} · ${phase}`.toUpperCase()), file);
        assert.ok(header.includes(`id="landscape-${scene}"`), file);
        assert.ok(footer.includes(palettes[weather][theme].border), file);
      }
    }
    assert.equal(sources.size, 7);
  }
  await assert.rejects(resolveWeather({ station: "../invalid", weather: "clear" }), /--station/);
});

test("stations skipped for a duplicate effect keep their turn", async (t) => {
  const outputDir = await tempDir(t);
  const fetchImpl = async () => readings(71, 3, 3, 3, 0, 61);
  const sequence = [];
  for (let i = 0; i < 6; i++) {
    const { station } = await renderProfile({ outputDir, env: {}, fetchImpl });
    sequence.push(station);
  }
  assert.deepEqual(sequence, ["Sapporo", "Tel Aviv", "Jerusalem", "Davos", "Tórshavn", "Ushuaia"]);
});

test("manual overrides never replace the last good reading during an outage", async (t) => {
  const outputDir = await tempDir(t);
  const stateFile = join(outputDir, "state", "weather.json");
  const warnings = [];
  const options = { outputDir, stateFile, env: {}, warn: message => warnings.push(message) };
  const live = await renderProfile({ ...options, temp: "0", fetchImpl: async () => readings(71, 2, 3, 45, 0, 95) });
  assert.equal(live.temp, 0);
  await renderProfile({ ...options, weather: "fog", temp: 50 });
  const stored = JSON.parse(await readFile(stateFile, "utf8"));
  assert.equal(stored.lastWeather, "fog");
  assert.deepEqual(stored.lastGood, { station: "Sapporo", weather: "snow", temp: 10 });

  const stale = await renderProfile({ ...options, sleep() {}, fetchImpl: async () => new Response(null, { status: 503 }) });
  assert.equal(stale.weather, "snow");
  assert.equal(stale.scene, "sapporo");
  assert.equal(stale.world, "city");
  assert.equal(stale.temp, 10);
  assert.equal(stale.cached, true);
  assert.match(warnings[0], /reusing.*Sapporo/);
  const header = await readFile(join(outputDir, "profile-header-dark.svg"), "utf8");
  assert.match(header, /SAPPORO · SNOW · 10°C · \d\d:\d\d · CACHED/);
  const recovered = await renderProfile({ ...options, fetchImpl: async () => readings(71, 71, 45, 61, 0, 99) });
  assert.equal(recovered.station, "Davos");
  assert.equal(recovered.weather, "fog");
});

test("corrupt persisted state cannot stop a first render or inject markup", async (t) => {
  const outputDir = await tempDir(t);
  const stateFile = join(outputDir, "state.json");
  const warnings = [];
  const options = { outputDir, stateFile, env: {}, warn: message => warnings.push(message) };
  await writeFile(stateFile, "{");
  const result = await renderProfile({ ...options, fetchImpl: async () => readings(0) });
  assert.equal(result.station, "Sapporo");
  assert.match(warnings[0], /unreadable weather state/);
  await writeFile(stateFile, JSON.stringify({ lastGood: { station: "<script>", weather: "snow", temp: 4 } }));
  const fallback = await renderProfile({ ...options, sleep() {}, fetchImpl: async () => readings(null) });
  assert.equal(fallback.weather, "clear");
  assert.equal(fallback.temp, null);
});

test("offline overrides bypass fetch and reject invalid arguments", async () => {
  const fetchImpl = t => assert.fail(`Unexpected request: ${t}`);
  const snow = await resolveWeather({ weather: "snow", temp: "-3.5", fetchImpl });
  assert.deepEqual(snow, { weather: "snow", world: "alpine", temp: -3.5 });
  await assert.rejects(resolveWeather({ weather: "unknown" }), /--weather/);
  await assert.rejects(resolveWeather({ weather: "rain", temp: "warm" }), /--temp/);
});

test("API errors, timeout and missing codes warn and fall back without inventing a temperature", async () => {
  for (const fetchImpl of [
    async () => { throw new DOMException("Timeout", "TimeoutError"); },
    async () => new Response(null, { status: 503 }),
    async () => new Response("not json"),
    async () => Response.json({ current: { weather_code: 100 } }),
  ]) {
    const warnings = [];
    const result = await resolveWeather({ env: {}, fetchImpl, sleep() {}, warn: message => warnings.push(message) });
    assert.deepEqual(result, { weather: "clear", world: "coastal", temp: null });
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Open-Meteo.*clear/);
  }
});

test("missing seasonal views keep the station and prefer the correct season", async (t) => {
  const dir = await tempDir(t);
  const warnings = [];
  const clock = { phase: "sunrise", season: "winter" };
  const load = () => loadScene("haifa", "light", dir, message => warnings.push(message), clock);
  for (const file of ["coastal-light.webp", "haifa-summer-sunrise.webp"]) {
    await copyFile(join(scenes, file), join(dir, file));
  }
  await load();
  assert.match(warnings.at(-1), /Missing haifa-winter-sunrise; using haifa-summer-sunrise.webp/);
  await copyFile(join(scenes, "haifa-winter-light.webp"), join(dir, "haifa-winter-light.webp"));
  await load();
  assert.match(warnings.at(-1), /Missing haifa-winter-sunrise; using haifa-winter-light.webp/);
});

test("invalid, oversize or missing images fall back to another scene in the same theme", async (t) => {
  const dir = await tempDir(t);
  const warnings = [];
  const load = () => loadScene("city", "dark", dir, message => warnings.push(message));
  await assert.rejects(load(), /No usable workstation/);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  await writeFile(join(dir, "city-dark.webp"), "bad image");
  await writeFile(join(dir, "city-dark.png"), Buffer.concat([png, Buffer.alloc(400_000)]));
  await writeFile(join(dir, "coastal-dark.png"), png);
  await copyFile(join(dir, "coastal-dark.png"), join(dir, "city-light.png"));
  assert.equal(await load(), `data:image/png;base64,${png.toString("base64")}`);
  assert.match(warnings.at(-1), /using coastal-dark\.png/);
});

const panels = {
  "profile-header": "1640 700",
  "profile-stack": "820 174",
  "daily-rotation": "820 132",
  "profile-footer": "820 110",
};
const effects = {
  clear: 'fill="#fffde3"',
  partly_cloudy: 'class="drift"',
  fog: 'fill="url(#mist)"',
  rain: "animation:shower",
  thunderstorm: 'class="flash"',
  snow: "animation:snowfall",
};

for (const [weather, world] of Object.entries(worlds)) {
  test(`${weather}: both themes share the track, conditions, palette and ${world} scenery`, async (t) => {
    const dir = await tempDir(t);
    const date = parseDate("1970-01-01");
    const result = await renderProfile({ date, weather, phase: "night", temp: "18.7", outputDir: dir });
    assert.equal(result.world, world);
    assert.deepEqual(result.track, tracks[0]);
    const sceneImg = await loadScene(world, "dark", scenes);
    for (const theme of themes) {
      const palette = palettes[weather][theme];
      const label = weather.toUpperCase().replaceAll("_", " ");
      for (const [panel, size] of Object.entries(panels)) {
        const file = `${panel}-${theme}.svg`;
        const svg = await readFile(join(dir, file), "utf8");
        assert.ok(svg.includes(`viewBox="0 0 ${size}"`), file);
        const [, width, height] = svg.match(/^<svg [^>]*width="(\d+)" height="(\d+)"/);
        assert.ok(Number(width) >= 1640 && Number(height) >= 220, file);
        assert.ok(svg.includes(palette.border), file);
        assert.equal(svg.includes("19°C"), panel !== "daily-rotation", file);
        assert.ok(svg.includes("@keyframes") && svg.includes("prefers-reduced-motion"), file);
        const markup = svg.replaceAll(/;base64,[^"]+/g, "");
        assert.ok(!/<script|(?:href|src)="https?:|url\(https?:|undefined|NaN/i.test(markup), file);
        if (panel === "daily-rotation") {
          assert.ok(svg.includes(tracks[0].track) && svg.includes(tracks[0].artist));
          assert.ok(svg.includes('id="shuffle"') && svg.includes("LISTEN ↗"));
          assert.ok(!svg.includes(palette.name.toUpperCase()) && !svg.includes(label));
          assert.equal(svg.match(/class="bar"/g).length, 27);
        } else if (panel === "profile-stack") {
          assert.ok(svg.includes("CORE STACK") && svg.includes("WEATHER // LIVE") && svg.includes("UPDATED "));
          assert.ok(svg.includes("AWS") && svg.includes("Kubernetes") && svg.includes("Rust"));
          assert.ok(svg.includes("CI/CD") && svg.includes("Ansible") && svg.includes("GitHub Actions") && svg.includes("Jenkins"));
        } else {
          assert.ok(svg.includes(effects[weather]) && svg.includes(world.toUpperCase()), file);
          assert.equal(svg.includes('class="flash"'), weather === "thunderstorm");
        }
        if (panel === "profile-header") {
          assert.ok(svg.includes('mask="url(#glass)"') && svg.includes('id="router"'));
          assert.ok(svg.includes(`href="${sceneImg.panorama}"`) && svg.includes(`href="${sceneImg.room}"`));
          assert.ok(svg.includes('id="room-foreground"') && svg.includes('id="room-light"'));
          assert.ok(svg.includes(label) && svg.includes('id="screens"'));
          assert.ok(svg.includes('class="view-1"') && svg.includes('class="view-2"') && svg.includes('class="view-3"'));
          const expectsRadar = ["rain", "thunderstorm", "snow", "fog"].includes(weather);
          assert.equal(svg.includes("DOPPLER // WEATHER RADAR"), expectsRadar);
          assert.equal(svg.includes("AUDIO // NOW PLAYING"), !expectsRadar);
          assert.equal(svg.includes('class="drop"'), ["rain", "thunderstorm"].includes(weather));
          assert.equal(svg.includes('id="condensation"'), weather === "fog");
          assert.equal(svg.includes('class="bank"'), weather === "snow");
        } else if (panel === "profile-footer") {
          assert.match(svg, /LOCAL \d\d:\d\d/);
          assert.doesNotMatch(svg, /THEME:|SUNSET/);
        }
      }
    }
  });
}

test("the CLI writes only the eight README assets and re-renders identical inputs byte for byte", async (t) => {
  const dir = await tempDir(t);
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const names = themes.flatMap(theme => Object.keys(panels).map(panel => `${panel}-${theme}.svg`));
  // A single picture per panel prevents GitHub from showing both themes at once.
  assert.equal(readme.match(/<img [^>]*width="820"/g).length, Object.keys(panels).length);
  const run = () => promisify(execFile)(process.execPath, [
    cli, `--output-dir=${dir}`, "--weather=rain", "--phase=dusk", "--at=1970-01-02T09:00:00Z", "--temp=0",
  ]);
  const { stdout } = await run();
  assert.ok(stdout.includes("dusk / city / rain / 0°C") && tracks.some(t => stdout.includes(t.track)));
  assert.deepEqual((await readdir(dir)).sort(), names.sort());
  const first = await Promise.all(names.map(name => readFile(join(dir, name))));
  await run();
  for (const [i, name] of names.entries()) {
    const theme = name.split("-").at(-1).split(".")[0];
    const path = `refs/heads/generated-assets/generated/designs/${name}`;
    assert.ok(readme.includes(`${path}?motion=animated#gh-${theme}-mode-only`), name);
    assert.ok(first[i].equals(await readFile(join(dir, name))), name);
  }
  // The SVG itself handles reduced motion; the README only selects a theme.
  assert.doesNotMatch(readme, /motion=still|#still/);
});
