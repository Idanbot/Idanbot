import { readFile } from "node:fs/promises";
import { escapeXml, randomSequence, repeat, svg } from "./svg.mjs";

export async function recordArt(track) {
  const file = new URL(`../../assets/records/${track.appleId}.webp`, import.meta.url);
  return `data:image/webp;base64,${await readFile(file, "base64")}`;
}

// Links embedded inside an SVG image aren't interactive on GitHub. The README
// links to this stable file on generated-assets, published alongside the player.
export function listeningPage(track) {
  const spotify = `https://open.spotify.com/track/${track.spotifyId}`;
  const apple = `https://music.apple.com/us/song/${track.appleId}`;
  return `# On rotation

[![${track.track} by ${track.artist} on Spotify](./designs/daily-rotation-dark.svg)](${spotify})

[**${track.track}**](${spotify}) · ${track.artist}

[Listen on Spotify](${spotify}) · [Apple Music](${apple})
`;
}

const css = `
  @keyframes meter { 0%,100% { transform:scaleY(.38) } 35% { transform:scaleY(1) } 70% { transform:scaleY(.63) } }
  @keyframes play { 0% { transform:scaleX(.06) } 96%,100% { transform:scaleX(1) } }
  .bar { transform-box:fill-box; transform-origin:center; animation:meter ease-in-out infinite }
  @keyframes level { 0%,100% {transform:scaleX(.58)} 12%,64% {transform:scaleX(.92)} 30%,75% {transform:scaleX(.45)} 47% {transform:scaleX(1)} 87% {transform:scaleX(.77)} }
  .level { transform-origin:left; transform-box:fill-box; animation:level 3.2s steps(10) infinite }
  .progress { transform-box:fill-box; transform-origin:left; transform:scaleX(.43); animation:play 34s linear -10s infinite }
  .track { font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif }`;

// Leave room for the cover and the rack divider.
const titleWidth = 342;
function truncate(text, limit, size) {
  const chars = Array.from(text);
  const widths = chars.map(c => /[MW@]|[^\x00-\x7f]/.test(c) ? 1 : /[A-Z]/.test(c) ? .78 : .59);
  let width = widths.reduce((sum, w) => sum + w, 0);
  if (chars.length <= limit && width * size <= titleWidth) return text;
  while (chars.length > limit - 3 || (width + 1) * size > titleWidth) {
    chars.pop();
    width -= widths.pop();
  }
  return chars.join("").trimEnd() + "...";
}

export function fitTitle(value) {
  const size = value.length > 25 ? 18 : value.length > 21 ? 21 : 23;
  return { title: truncate(value, 46, size), size };
}

function rackEar(p, x) {
  return `<g transform="translate(${x} 0)">
    <rect x="-18" y="1" width="36" height="130" rx="6" fill="${p.surfaceAlt}" stroke="${p.border}"/>
    ${[21, 111].map((y) => `<g transform="translate(0 ${y})">
      <rect x="-11" y="-6" width="22" height="12" rx="6" fill="${p.bg}" stroke="${p.border}"/>
      <circle r="5" fill="${p.surfaceAlt}" stroke="${p.textSecondary}" stroke-opacity=".5"/>
      <path d="M-2.5 2.5l5-5" stroke="${p.textSecondary}" stroke-width="1.6"/>
    </g>`).join("")}
    ${repeat(5, (i) => `<rect x="-7" y="${49 + 8 * i}" width="14" height="3" rx="1.5" fill="${p.bg}"/>`)}
  </g>`;
}

function waveform(p, seed = 411) {
  const random = randomSequence((Number(seed) >>> 0) || 411);
  const phase = (random(628) / 100);
  const freq = 0.85 + random(90) / 100;
  const bars = repeat(27, (i) => {
    const envelope = Math.sin(i * Math.PI / 26);
    const shape = .24 + .76 * Math.abs(Math.sin(freq * i + phase)) * (.72 + random(28) / 100);
    const h = Math.round(6 + 45 * envelope * shape);
    const dur = 860 + (i * 149 + random(240)) % 980;
    const delay = i * 193 + random(300);
    return `<rect class="bar" x="${548 + 7.5 * i}" y="${50 - h / 2}" width="5" height="${h}" rx="2.5" style="animation-duration:${dur}ms;animation-delay:-${delay}ms"/>`;
  });
  return `<defs>
    <linearGradient id="spectrum" gradientUnits="userSpaceOnUse" x1="548" x2="748">
      <stop stop-color="${p.accent}"/><stop offset="1" stop-color="${p.accentAlt}"/>
    </linearGradient>
    <pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="1" height="1" fill="${p.textSecondary}" opacity=".3"/>
    </pattern>
  </defs>
  <rect x="534" y="14" width="226" height="66" rx="6" fill="url(#grid)"/>
  <path d="M548 50h200" stroke="${p.glow}" opacity=".48"/>
  <g fill="url(#spectrum)">${bars}</g>
  ${["L", "R"].map((side, i) => `<g transform="translate(548 ${87 + i * 13})">
    <text y="6" font-size="10" fill="${p.textSecondary}">${side}</text>
    <rect x="15" width="184" height="5" fill="${p.surfaceAlt}"/>
    <rect class="level" x="15" width="184" height="5" fill="${p.ledPrimary}" style="animation-delay:-${i * .42}s"/>
    <path d="M15 2.5h184" stroke="${p.bg}" stroke-width="6" stroke-dasharray="2 6"/>
    <rect x="194" width="5" height="5" fill="${p.ledSecondary}" class="pulse"/>
  </g>`).join("")}`;
}

export function renderMusicPlayer(state, track, cover) {
  const p = state.palette;
  const { title, size } = fitTitle(track.track);
  return svg({
    width: 820, height: 132, scale: 2,
    title: `On rotation: ${track.track} by ${track.artist}`, css,
    body: `<defs>
      <linearGradient id="chassis" x2="0" y2="1">
        <stop stop-color="${p.surfaceAlt}"/><stop offset=".4" stop-color="${p.surface}"/><stop offset="1" stop-color="${p.surfaceAlt}"/>
      </linearGradient>
      <clipPath id="cover-clip"><rect x="68" y="24" width="84" height="84" rx="5"/></clipPath>
    </defs>
    <rect x="1" y="1" width="818" height="130" rx="7" fill="url(#chassis)" stroke="${p.border}" stroke-width="2"/>
    ${rackEar(p, 19)}${rackEar(p, 801)}
    <path d="M39 5h742" stroke="${p.textSecondary}" stroke-opacity=".23"/>
    <circle class="pulse" cx="47" cy="23" r="7" fill="${p.ledPrimary}" opacity=".22" fill-opacity=".25"/>
    <circle cx="47" cy="23" r="3" fill="${p.ledPrimary}"/>
    <g fill="${p.bg}" stroke="${p.border}">
      <rect x="57" y="13" width="466" height="106" rx="7"/>
      <rect x="533" y="13" width="228" height="106" rx="7"/>
    </g>
    ${cover ? `<image x="68" y="24" width="84" height="84" clip-path="url(#cover-clip)" href="${cover}"/><rect x="68" y="24" width="84" height="84" rx="5" fill="none" stroke="${p.border}" stroke-opacity=".75"/>` : ""}
    <circle cx="170" cy="34" r="3.6" fill="${p.accent}"/>
    <text x="181" y="38" font-size="12" font-weight="bold" fill="${p.accent}">ON ROTATION</text>
    <g transform="translate(410 24)">
      <rect width="64" height="18" rx="4" fill="${p.surfaceAlt}" stroke="${p.border}" stroke-opacity=".7"/>
      <text x="32" y="12.5" text-anchor="middle" font-size="9.5" fill="${p.textSecondary}">LISTEN ↗</text>
    </g>
    <g id="shuffle" transform="translate(484 26) scale(2)" shape-rendering="crispEdges" fill="${p.accent}">
      <path d="M0 1h3v1H0zM3 2h1v1H3zM4 3h1v1H4zM6 5h1v1H6zM7 6h3v1H7z"/>
      <path d="M0 6h3v1H0zM3 5h1v1H3zM4 4h1v1H4zM5 3h1v1H5zM6 2h1v1H6zM7 1h3v1H7z"/>
      <path class="pulse" d="M9 0h1v1h1v1h-1v1H9zM9 5h1v1h1v1h-1v1H9z"/>
    </g>
    <svg x="166" y="44" width="${titleWidth}" height="54" overflow="hidden">
      <text class="track" y="23" font-weight="700" font-size="${size}" fill="${p.textPrimary}">${escapeXml(title)}</text>
      <text class="track" y="45" font-size="16" fill="${p.textSecondary}">${escapeXml(truncate(track.artist, 44, 16))}</text>
    </svg>
    <rect x="166" y="102" width="${titleWidth}" height="3" fill="${p.surfaceAlt}" rx="1.5"/>
    <rect class="progress" x="166" y="102" width="${titleWidth}" height="3" fill="${p.accent}" rx="1.5"/>
    ${waveform(p, track.appleId)}`,
  });
}
