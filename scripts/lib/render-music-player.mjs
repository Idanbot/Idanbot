import { escapeXml, repeat, svg } from "./svg.mjs";

const css = `
  @keyframes meter { 0%,100% { transform:scaleY(.38) } 35% { transform:scaleY(1) } 70% { transform:scaleY(.63) } }
  @keyframes play { 0% { transform:scaleX(.06) } 96%,100% { transform:scaleX(1) } }
  .bar { transform-box:fill-box; transform-origin:center; animation:meter ease-in-out infinite }
  .progress { transform-box:fill-box; transform-origin:left; transform:scaleX(.43); animation:play 34s linear -10s infinite }
  .track { font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif }`;

// Bound wide glyphs as well as character count within the 411-unit OLED.
function truncate(text, limit, size) {
  const chars = Array.from(text);
  const widths = chars.map(c => /[MW@]|[^\x00-\x7f]/.test(c) ? 1 : /[A-Z]/.test(c) ? .78 : .59);
  let width = widths.reduce((sum, w) => sum + w, 0);
  if (chars.length <= limit && width * size <= 411) return text;
  while (chars.length > limit - 3 || (width + 1) * size > 411) {
    chars.pop();
    width -= widths.pop();
  }
  return chars.join("").trimEnd() + "...";
}

export function fitTitle(value) {
  const size = value.length > 34 ? 18 : value.length > 24 ? 21 : 24;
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

function waveform(p) {
  const bars = repeat(27, (i) => {
    const envelope = Math.sin(i * Math.PI / 26);
    const h = Math.round(9 + 68 * envelope * (.28 + .72 * Math.abs(Math.sin(1.29 * i))));
    return `<rect class="bar" x="${531 + 8 * i}" y="${66 - h / 2}" width="5" height="${h}" rx="2.5" style="animation-duration:${940 + i * 149 % 980}ms;animation-delay:-${i * 217}ms"/>`;
  });
  return `<defs>
    <linearGradient id="spectrum" gradientUnits="userSpaceOnUse" x1="531" x2="744">
      <stop stop-color="${p.accent}"/><stop offset="1" stop-color="${p.accentAlt}"/>
    </linearGradient>
    <pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="1" height="1" fill="${p.textSecondary}" opacity=".3"/>
    </pattern>
  </defs>
  <rect x="514" y="14" width="246" height="104" rx="6" fill="url(#grid)"/>
  <path d="M527 66h220" stroke="${p.glow}" opacity=".48"/>
  <g fill="url(#spectrum)">${bars}</g>`;
}

export function renderMusicPlayer(state, track) {
  const p = state.palette;
  const { title, size } = fitTitle(track.track);
  return svg({
    width: 820, height: 132, scale: 10,
    title: `On rotation: ${track.track} by ${track.artist}`, css,
    body: `<defs>
      <linearGradient id="chassis" x2="0" y2="1">
        <stop stop-color="${p.surfaceAlt}"/><stop offset=".4" stop-color="${p.surface}"/><stop offset="1" stop-color="${p.surfaceAlt}"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="818" height="130" rx="7" fill="url(#chassis)" stroke="${p.border}" stroke-width="2"/>
    ${rackEar(p, 19)}${rackEar(p, 801)}
    <path d="M39 5h742" stroke="${p.textSecondary}" stroke-opacity=".23"/>
    <circle class="pulse" cx="47" cy="23" r="7" fill="${p.ledPrimary}" opacity=".22" fill-opacity=".25"/>
    <circle cx="47" cy="23" r="3" fill="${p.ledPrimary}"/>
    <g fill="${p.bg}" stroke="${p.border}">
      <rect x="57" y="13" width="445" height="106" rx="7"/>
      <rect x="513" y="13" width="248" height="106" rx="7"/>
    </g>
    <circle cx="78" cy="34" r="3.6" fill="${p.accent}"/>
    <text x="89" y="38" font-size="12" font-weight="bold" fill="${p.accent}">ON ROTATION</text>
    <svg x="74" y="44" width="411" height="54" overflow="hidden">
      <text class="track" y="23" font-weight="700" font-size="${size}" fill="${p.textPrimary}">${escapeXml(title)}</text>
      <text class="track" y="45" font-size="16" fill="${p.textSecondary}">${escapeXml(truncate(track.artist, 44, 16))}</text>
    </svg>
    <rect x="74" y="102" width="411" height="3" fill="${p.surfaceAlt}" rx="1.5"/>
    <rect class="progress" x="74" y="102" width="411" height="3" fill="${p.accent}" rx="1.5"/>
    ${waveform(p)}`,
  });
}
