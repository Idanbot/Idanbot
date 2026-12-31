import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import masks from "../../config/scene-masks.json" with { type: "json" };
import stations from "../../config/stations.json" with { type: "json" };
import { conditions, escapeXml, repeat, svg } from "./svg.mjs";
import { glassCss, glassDetails } from "./glass.mjs";
import { roomForeground, seasons, skyLight, workstationImage } from "./daylight.mjs";
import { landscape, landscapeCss } from "./landscape.mjs";
import { ambientLight, monitors, workspaceCss } from "./workspace.mjs";
import { weatherCss, weatherLayer } from "./weather-layer.mjs";

const sceneDir = fileURLToPath(new URL("../../assets/scenes/", import.meta.url));
const formats = {
  webp: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
  png: (b) => b.toString("hex", 0, 8) === "89504e470d0a1a0a",
  jpg: (b) => b.toString("hex", 0, 3) === "ffd8ff",
};

function imageDimensions(bytes, extension) {
  if (extension === "png" && bytes.length >= 24) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (extension === "webp" && bytes.length >= 30) {
    const chunk = bytes.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      return {
        width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)),
        height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)),
      };
    }
    if (chunk === "VP8 " && bytes.length >= 30) {
      return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === "VP8L" && bytes.length >= 25) {
      const bits = bytes.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

async function loadRoomLayer(theme, dir) {
  try {
    const bytes = await readFile(join(dir, `room-${theme}.webp`));
    if (bytes.length >= 24 && formats.webp(bytes) && bytes.length < 400_000) {
      return `data:image/webp;base64,${bytes.toString("base64")}`;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return null;
}

export async function loadScene(requested, theme, dir = sceneDir, warn = console.warn, clock = {}) {
  const station = stations.find(s => s.scene === requested);
  const worlds = new Set([station?.world ?? requested, "coastal", "city", "alpine"]);
  const candidates = [];
  if (station) {
    const season = seasons.includes(clock.season) ? clock.season : "summer";
    const solar = ["sunrise", "dusk"].includes(clock.phase);
    // Keep the correct season and landmark before trying other seasons or generic worlds.
    for (const variant of new Set([season, "summer", ...seasons])) {
      if (solar) candidates.push(`${requested}-${variant}-${clock.phase}`);
      candidates.push(`${requested}-${variant}-${theme}`);
    }
  }
  for (const mode of [theme, theme === "dark" ? "light" : "dark"]) {
    for (const world of worlds) candidates.push(`${world}-${mode}`);
  }
  for (const base of candidates) {
    for (const [extension, valid] of Object.entries(formats)) {
      const file = `${base}.${extension}`;
      let bytes;
      try {
        bytes = await readFile(join(dir, file));
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw error;
      }
      if (bytes.length < 24 || !valid(bytes) || bytes.length >= 400_000) {
        warn(`Skipping ${file}: expected a valid ${extension} under 400 KB.`);
        continue;
      }
      if (base !== candidates[0]) warn(`Missing ${candidates[0]}; using ${file}.`);
      const mime = extension === "jpg" ? "jpeg" : extension;
      const uri = `data:image/${mime};base64,${bytes.toString("base64")}`;
      const dims = imageDimensions(bytes, extension);
      // Window-only panoramas (1128x408, aspect ~2.76) pair with the alpha-cutout room layer.
      const windowOnly = dims && dims.height > 0 && dims.width / dims.height > 2.55;
      if (windowOnly) {
        const room = await loadRoomLayer(theme, dir);
        if (room) return { panorama: uri, room };
      }
      return uri;
    }
  }
  throw new Error("No usable workstation scene. See assets/scenes/README.md.");
}

const css = `${weatherCss}
  ${landscapeCss}
  ${glassCss}
  ${workspaceCss}
  @keyframes activity { 0%,27%,43%,65%,100% { opacity:.2 } 29%,40%,68%,80% { opacity:1 } }
  @keyframes sequence { 0%,25%,100% { opacity:.2 } 8%,16% { opacity:1 } }
  @keyframes steam {
    0% { opacity:0; transform:translate(0,0) }
    31% { opacity:.64; transform:translate(-4px,-29px) }
    65% { opacity:.36; transform:translate(5px,-60px) }
    100% { opacity:0; transform:translate(-2px,-95px) }
  }
  .steam { opacity:0; animation:steam 4.5s steps(38) infinite }
  .monitor { animation:activity 2.8s steps(1) infinite }`;

function overcast({ weather, lighting, scene }) {
  if (!scene || weather === "clear") return "";
  const sky = {
    partly_cloudy: ["#cbd9e7", .18],
    fog: ["#acbdc4", .48],
    rain: ["#344e65", .64],
    thunderstorm: ["#19283f", .82],
    snow: ["#cadce9", .67],
  };
  const [tint, strength] = sky[weather];
  const dark = lighting.mode === "dark";
  return `<defs><linearGradient id="overcast" x2="0" y2="1">
    <stop stop-color="${dark ? "#182839" : tint}" stop-opacity="${strength}"/>
    <stop offset="1" stop-color="${tint}" stop-opacity="${strength * (dark ? .1 : .42)}"/>
  </linearGradient></defs>
  <rect width="1640" height="700" fill="url(#overcast)"/>`;
}

function windowWeather(state) {
  const { windowPanes, occluders } = masks;
  const { x, y, height } = windowPanes[0];
  const right = windowPanes.at(-1);
  return `<defs><mask id="glass" maskUnits="userSpaceOnUse" x="0" y="0" width="1640" height="700">
    ${windowPanes.map((p) => `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" fill="white"/>`).join("")}
    ${Object.values(occluders).map((points) => `<polygon points="${points.join(" ")}" fill="black"/>`).join("")}
  </mask></defs>
  <g id="window-weather" mask="url(#glass)">
    ${state.lighting.painted ? "" : skyLight(state.lighting)}
    ${landscape(state)}
    ${overcast(state)}
    <g transform="translate(${x} ${y})">${weatherLayer(state, right.x + right.width - x, height)}</g>
    ${glassDetails(state.weather, windowPanes)}
  </g>`;
}

function workspace(palette) {
  const leds = Object.entries(masks.hardwareLeds).map(([unit, points]) => {
    const size = unit === "router" ? 3 : 4;
    return `<g id="${unit}">${points.map(([x, y], i) => {
      const color = unit === "amp" || i % 4 === 3 ? palette.ledSecondary : palette.ledPrimary;
      const blink = unit === "router" ? `sequence 2s linear -${i * .18}s` :
        unit === "amp" ? "pulse 4s ease-in-out" : `activity ${1920 + 139 * i}ms steps(1) -${761 * i}ms`;
      return `<g transform="translate(${x} ${y})" fill="${color}" style="animation:${blink} infinite">
        <circle r="${size * 1.6}" opacity=".23"/><rect x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}"/>
      </g>`;
    }).join("")}</g>`;
  }).join("");
  return `${leds}
    <g transform="translate(${masks.coffeeSteam.join(" ")})" fill="none" stroke="#fff9e9" stroke-width="3">
      ${repeat(3, i => `<path class="steam" style="animation-delay:-${1.5 * i}s" d="M${i * 5 - 6} -4v-8h4v-9h-5v-7h-4v-7"/>`)}
    </g>`;
}

function hudIcon(weather, dark, palette) {
  const c = palette.accent;
  const alt = palette.ledSecondary;
  switch (weather) {
    case "clear":
      return dark
        ? `<path d="M10 3a7 7 0 1 0 7 9.5A5.5 5.5 0 0 1 10 3Z" fill="${alt}"/>`
        : `<circle cx="9" cy="9" r="4" fill="${alt}"/><path d="M9 1.5v2M9 14.5v2M1.5 9h2M14.5 9h2M3.7 3.7l1.4 1.4M12.9 12.9l1.4 1.4M14.3 3.7l-1.4 1.4M5.1 12.9l-1.4 1.4" stroke="${alt}" stroke-width="1.5" stroke-linecap="round"/>`;
    case "partly_cloudy":
      return `<circle cx="6.5" cy="6.5" r="3" fill="${alt}"/><path d="M5 14h9.5a3 3 0 0 0 .4-6 4 4 0 0 0-7.7-1A2.6 2.6 0 0 0 5 14Z" fill="${c}"/>`;
    case "fog":
      return `<path d="M2 6h14M4 10h12M2 14h10" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
    case "rain":
      return `<path d="M4 10h10a3 3 0 0 0 .3-6 4 4 0 0 0-7.7-.8A2.5 2.5 0 0 0 4 10Z" fill="${c}"/><path d="M6 12.5l-1 3.5M10 12.5l-1 3.5M13.5 12.5l-1 3.5" stroke="${palette.ledPrimary}" stroke-width="1.6" stroke-linecap="round"/>`;
    case "thunderstorm":
      return `<path d="M4 9.5h10a2.8 2.8 0 0 0 .3-5.6 3.8 3.8 0 0 0-7.4-.8A2.4 2.4 0 0 0 4 9.5Z" fill="${c}"/><path d="M10 10l-3 4h2.5l-1.2 4 4.2-5h-2.6Z" fill="${alt}"/>`;
    case "snow":
      return `<path d="M9 2v14M3 5.5l12 7M15 5.5l-12 7" stroke="${palette.ledPrimary}" stroke-width="1.6" stroke-linecap="round"/>`;
    default:
      return `<circle cx="9" cy="9" r="4" fill="${c}"/>`;
  }
}

export function renderHeader(state, image) {
  const { palette, world, clock } = state;
  const place = state.station ?? world;
  const parts = [place.toUpperCase(), conditions(state)];
  if (clock?.local) parts.push(clock.local);
  if (state.cached) parts.push("CACHED");
  const label = parts.join(" · ");
  const hasRoom = typeof image === "object" && Boolean(image.room);
  return svg({
    width: 1640, height: 700, scale: 2, title: `Idan's workstation: ${label}`, css,
    body: `<defs><clipPath id="frame"><rect width="1640" height="700" rx="14"/></clipPath></defs>
    <g clip-path="url(#frame)">
      ${workstationImage(image, state.lighting)}
      ${hasRoom ? windowWeather(state) : ""}
      ${roomForeground(image)}
      ${ambientLight(state)}
      ${hasRoom ? "" : windowWeather(state)}
      ${monitors(state)}
      ${workspace(palette)}
      <g transform="translate(${masks.hud.x} ${masks.hud.y})">
        <rect width="${74 + Math.ceil(label.length * 10.9)}" height="43" rx="7" fill="${palette.bg}" opacity=".94" stroke="${palette.border}" stroke-width="2"/>
        <rect class="pulse" x="14" y="17" width="8" height="8" rx="2" fill="${palette.ledPrimary}"/>
        <g transform="translate(30 12.5)">${hudIcon(state.weather, state.lighting.mode === "dark", palette)}</g>
        <text x="56" y="28" font-size="18" fill="${palette.textPrimary}">${escapeXml(label)}</text>
      </g>
    </g>
    <rect x="1" y="1" width="1638" height="698" rx="14" fill="none" stroke="${palette.border}" stroke-width="2"/>`,
  });
}
