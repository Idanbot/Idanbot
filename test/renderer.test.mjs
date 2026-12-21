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

test("the track advances at UTC midnight and wraps through the catalog", () => {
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
    current: "weather_code,temperature_2m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
  });
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(result.weather, "thunderstorm");
  assert.equal(result.temp, 17.4);
});

function readings(...codes) {
  return Response.json(codes.map((weather_code, i) => ({ current: { weather_code, temperature_2m: i + 10 } })));
}

test("one request rotates through all six stations and wraps without changing the daily track", async (t) => {
  const outputDir = await tempDir(t);
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    assert.equal(url.searchParams.get("latitude"), "43.0618,32.0853,46.8027,-54.8019,31.7683,62.0079");
    assert.equal(url.searchParams.get("longitude"), "141.3545,34.7818,9.836,-68.303,35.2137,-6.79");
    return readings(71, 0, 45, 61, 2, 95);
  };
  const env = { WEATHER_LAT: "", WEATHER_LON: "" };
  const expected = ["Sapporo", "Tel Aviv", "Davos", "Ushuaia", "Jerusalem", "Tórshavn", "Sapporo"];
  for (const [i, station] of expected.entries()) {
    const date = new Date(i * 6 * 3600_000);
    const result = await renderProfile({ outputDir, date, env, fetchImpl });
    assert.equal(result.station, station);
    assert.equal(result.temp, 10 + i % 6);
    assert.equal(result.track, i < 4 ? tracks[0] : tracks[1]);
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
  for (const { name, scene, world } of stations) {
    const weather = world === "alpine" ? "clear" : "snow";
    const result = await renderProfile({ outputDir, station: scene, weather });
    assert.equal(result.world, world);
    assert.equal(result.station, name);
    for (const theme of themes) {
      const file = `${scene}-${theme}.webp`;
      const bytes = await readFile(join(scenes, file));
      assert.ok(bytes.length < 400_000, file);
      const header = await readFile(join(outputDir, `profile-header-${theme}.svg`), "utf8");
      const footer = await readFile(join(outputDir, `profile-footer-${theme}.svg`), "utf8");
      assert.ok(header.includes(bytes.toString("base64")), file);
      assert.ok(header.includes(`${name.toUpperCase()} · ${weather.toUpperCase()}`), file);
      assert.ok(footer.includes(name.toUpperCase()), file);
      assert.ok(footer.includes(palettes[weather][theme].border), file);
    }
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

  const stale = await renderProfile({ ...options, fetchImpl: async () => new Response(null, { status: 503 }) });
  assert.equal(stale.weather, "snow");
  assert.equal(stale.scene, "sapporo");
  assert.equal(stale.world, "city");
  assert.equal(stale.temp, 10);
  assert.equal(stale.cached, true);
  assert.match(warnings[0], /reusing.*Sapporo/);
  const header = await readFile(join(outputDir, "profile-header-dark.svg"), "utf8");
  assert.ok(header.includes("SAPPORO · SNOW · 10°C · CACHED"));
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
  const fallback = await renderProfile({ ...options, fetchImpl: async () => readings(null) });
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
    const result = await resolveWeather({ env: {}, fetchImpl, warn: message => warnings.push(message) });
    assert.deepEqual(result, { weather: "clear", world: "coastal", temp: null });
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Open-Meteo.*clear/);
  }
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
  "daily-rotation": "820 132",
  "profile-footer": "820 110",
};
const effects = {
  clear: { dark: 'fill="#fffde3"', light: 'class="glint"' },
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
    const result = await renderProfile({ date, weather, temp: "18.7", outputDir: dir });
    assert.equal(result.world, world);
    assert.deepEqual(result.track, tracks[0]);
    for (const theme of themes) {
      const palette = palettes[weather][theme];
      const label = weather.toUpperCase().replaceAll("_", " ");
      for (const [panel, size] of Object.entries(panels)) {
        const file = `${panel}-${theme}.svg`;
        const svg = await readFile(join(dir, file), "utf8");
        assert.ok(svg.includes(`viewBox="0 0 ${size}"`), file);
        const [, width, height] = svg.match(/^<svg [^>]*width="(\d+)" height="(\d+)"/);
        assert.ok(Number(width) >= 1920 && Number(height) >= 1080, file);
        assert.ok(svg.includes(palette.border), file);
        assert.equal(svg.includes("19°C"), panel === "profile-header", file);
        assert.ok(svg.includes("@keyframes") && svg.includes("prefers-reduced-motion"), file);
        const markup = svg.replace(/;base64,[^"]+/, "");
        assert.ok(!/<script|(?:href|src)="https?:|url\(https?:|undefined|NaN/i.test(markup), file);
        if (panel === "daily-rotation") {
          assert.ok(svg.includes(tracks[0].track) && svg.includes(tracks[0].artist));
          assert.ok(!svg.includes(palette.name.toUpperCase()) && !svg.includes(label));
          assert.equal(svg.match(/class="bar"/g).length, 27);
        } else {
          const effect = weather === "clear" ? effects.clear[theme] : effects[weather];
          assert.ok(svg.includes(effect) && svg.includes(world.toUpperCase()), file);
          assert.equal(svg.includes('class="flash"'), weather === "thunderstorm");
        }
        if (panel === "profile-header") {
          assert.ok(svg.includes('mask="url(#glass)"') && svg.includes('id="router"'));
          assert.ok(svg.includes(`href="${await loadScene(world, theme, scenes)}"`));
          assert.ok(svg.includes(label) && svg.includes('id="room-light"'));
          for (const sensor of ["logs", "history", "sample"]) assert.ok(svg.includes(`class="${sensor}"`));
          assert.equal(svg.includes('class="drop"'), ["rain", "thunderstorm"].includes(weather));
          assert.equal(svg.includes('id="condensation"'), weather === "fog");
          assert.equal(svg.includes('class="bank"'), weather === "snow");
        } else if (panel === "profile-footer") {
          assert.ok(svg.includes(palette.name.toUpperCase()));
        }
      }
    }
  });
}

test("the CLI writes only the six README assets and re-renders identical inputs byte for byte", async (t) => {
  const dir = await tempDir(t);
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const names = themes.flatMap(theme => Object.keys(panels).map(panel => `${panel}-${theme}.svg`));
  // A single picture per panel prevents GitHub from showing both themes at once.
  assert.equal(readme.match(/<img [^>]*width="820"/g).length, Object.keys(panels).length);
  const run = () => promisify(execFile)(process.execPath, [
    cli, `--output-dir=${dir}`, "--weather=rain", "--date=1970-01-02", "--temp=0",
  ]);
  const { stdout } = await run();
  assert.ok(stdout.includes("city / rain / 0°C") && stdout.includes(tracks[1].track));
  assert.deepEqual((await readdir(dir)).sort(), names.sort());
  const first = await Promise.all(names.map(name => readFile(join(dir, name))));
  await run();
  for (const [i, name] of names.entries()) {
    const theme = name.split("-").at(-1).split(".")[0];
    // A fragment alone doesn't give the static image its own browser cache entry.
    const path = `refs/heads/generated-assets/generated/designs/${name}`;
    assert.ok(readme.includes(`${path}?motion=animated#gh-${theme}-mode-only`), name);
    assert.ok(readme.includes(`${path}?motion=still#still`), name);
    assert.ok(first[i].equals(await readFile(join(dir, name))), name);
  }
});
