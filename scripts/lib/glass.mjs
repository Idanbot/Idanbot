import { randomSequence, repeat } from "./svg.mjs";

export const glassCss = `
  @keyframes downGlass {
    0% { opacity:0; transform:translateY(-10px) }
    12%,40% { opacity:.8; transform:translateY(0) }
    54%,74% { transform:translateY(22px) }
    90% { opacity:.65 }
    100% { opacity:0; transform:translateY(81px) }
  }
  @keyframes driftBank { from { transform:scaleY(.45) } to { transform:scaleY(1) } }
  .drop { animation:downGlass 10s ease-in-out infinite }
  .bank { transform-box:fill-box; transform-origin:bottom; animation:driftBank 24s ease-in-out infinite alternate }`;

function droplets(width, height, random, storm) {
  const count = Math.ceil(width / (storm ? 16 : 27));
  return repeat(count, () => `<g transform="translate(${random(width)} ${random(height)})">
    <g class="drop" style="animation-delay:-${random(15)}s;animation-duration:${6 + random(9)}s">
      <path d="M0 -19V2" stroke="#e7faff" stroke-opacity=".32" stroke-width="2"/>
      <path d="M-2 0h4v6h-4z" fill="#142a40" opacity=".6"/>
      <path d="M-2 0h4v2h-2v2h-2Z" fill="#e7fbff"/>
    </g>
  </g>`);
}

function condensation(width, height, random) {
  const beads = repeat(70, () => {
    const x = random(2) ? random(45) : width - random(45);
    return `M${x} ${random(height)}h2v${2 + random(6)}h-2Z`;
  });
  return `<rect width="${width}" height="${height}" fill="url(#condensation)"/>
    <path d="${beads}" fill="#f6ffff" opacity=".4"/>`;
}

function snowBank(width, height, random) {
  const edge = repeat(Math.ceil(width / 8), i => {
    const h = 7 + Math.round(3 * Math.sin(i * .3)) + random(6);
    return `V${height - h}h8`;
  });
  return `<rect y="${height - 4}" width="${width}" height="4" fill="#bad5f3"/>
    <path class="bank" d="M0 ${height}${edge}V${height}Z" fill="#f3fcff"/>`;
}

export function glassDetails(weather, panes) {
  const random = randomSequence(177);
  const fog = `<defs><radialGradient id="condensation">
    <stop offset=".45" stop-color="#f3fcff" stop-opacity="0"/>
    <stop offset="1" stop-color="#f3fcff" stop-opacity=".22"/>
  </radialGradient></defs>`;
  const effect = { rain: droplets, thunderstorm: droplets, snow: snowBank, fog: condensation }[weather];
  if (!effect) return "";
  return (weather === "fog" ? fog : "") + panes.map(({ x, y, width, height }) =>
    `<g transform="translate(${x} ${y})">${effect(width, height, random, weather === "thunderstorm")}</g>`
  ).join("");
}
