import { randomSequence, repeat, svg } from "./svg.mjs";
import { weatherCss, weatherLayer } from "./weather-layer.mjs";

const css = `${weatherCss}
  @keyframes beacon { 0%,100% { opacity:.12 } 40% { opacity:.9 } }
  @keyframes shimmer { 0%,100% { opacity:.12 } 50% { opacity:.9; transform:translateX(5px) } }
  .beacon { animation:beacon 6s ease-in-out infinite }
  .wave { animation:shimmer 4s ease-in-out infinite }`;

function city(p, random, scene) {
  if (scene === "jerusalem") return oldCity(p, random);
  const skyline = repeat(42, (i) => {
    const x = i * 20;
    const y = 19 + random(42);
    return `<path fill="${p.border}" opacity=".55" d="M${x} 84V${y}h${17 + random(15)}V84Z"/>`;
  });
  const towers = repeat(27, (i) => {
    const behindTower = scene === "sapporo" && i >= 17 && i <= 19;
    const y = behindTower ? 65 : ([4, 18, 22].includes(i) ? 15 : 29 + random(35));
    const rows = Math.floor((80 - y) / 7);
    const windows = repeat(rows * 4, (j) => {
      if (random(3) === 0) return "";
      const blink = random(6) === 0 ? `class="pulse" style="animation-delay:-${random(35) / 10}s"` : "";
      return `<rect ${blink} x="${4 + j % 4 * 6}" y="${y + 5 + Math.floor(j / 4) * 7}" width="3" height="3" fill="${random(3) ? p.ledPrimary : p.ledSecondary}"/>`;
    });
    return `<g transform="translate(${i * 31} 0)">
      <path fill="${p.surface}" d="M0 84V${y}h27v4h3V84Z"/>
      <path fill="${p.bg}" d="M0 84V${y}h26V84Z"/>
      ${y < 32 ? `<path fill="${p.bg}" d="M5 ${y}v-4h7v-7h2v7h6v4Z"/><rect class="pulse" x="11" y="${y - 12}" width="4" height="2" fill="${p.accentAlt}"/>` : ""}
      ${windows}
    </g>`;
  });
  const tower = `<g transform="translate(572 0)" fill="${p.accentAlt}">
    <path d="M-1 6h2v25h-2Zm-5 26h4v18l-14 22h-6l16-25Zm8 0h4v15l16 25h-6L2 50Z"/>
    <path d="M-11 25h22v9h-22Zm-3 24h26v6h-26Z"/>
    <path d="M-9 29h18M-12 52h24M-6 36l11 10M5 36l-11 10" stroke="${p.ledPrimary}" stroke-width="2"/>
    <rect class="pulse" x="-2" y="4" width="4" height="4" fill="${p.ledSecondary}"/>
  </g>`;
  return skyline + towers + (scene === "sapporo" ? tower : "");
}

function oldCity(p, random) {
  const homes = repeat(46, i => {
    const y = 39 + random(23);
    return `<g transform="translate(${i * 18} ${y})">
      <path fill="${p.surfaceAlt}" d="M0 32V0h21v32Z"/>
      <path fill="${p.bg}" d="M0 32V3h17v29Z"/>
      <path fill="${p.ledSecondary}" d="M3 8h3v4H3ZM9 8h3v4H9Z"/>
    </g>`;
  });
  return `<path fill="${p.border}" d="M0 41Q95 7 220 37T477 36 820 31V84H0Z"/>
    ${homes}
    <path fill="${p.surface}" d="M100 70V32h-3l10-17 10 17h-3v38Z"/>
    <path fill="${p.ledSecondary}" d="M105 36h4v8h-4Z"/>
    <path fill="${p.accent}" d="M565 72V43h8v-8h50v8h8v29Z"/>
    <path fill="${p.ledSecondary}" d="M575 35v-7h3v-5h4v-4h7v-3h8V9h2v7h8v3h7v4h4v5h3v7Z"/>
    ${repeat(6, i => `<path fill="${p.bg}" d="M${574 + i * 9} 63v-13h2v-2h3v2h1v13Z"/>`)}
    <path fill="${p.surface}" d="M0 83V65${"h8v-4h7v4".repeat(55)}V83Z"/>
    <path d="M0 70h820" stroke="${p.border}" stroke-width="2"/>`;
}

function coastalLandmark(p, scene, random) {
  if (scene === "tel-aviv") {
    const hotels = repeat(11, i => {
      const y = 12 + random(31);
      return `<g transform="translate(${501 + i * 29} ${y})">
        <path fill="${p.surface}" d="M0 0h25v${55 - y}H0Z"/>
        ${repeat(Math.floor((55 - y) / 6), j => `<path stroke="${j % 3 ? p.ledSecondary : p.accent}" stroke-width="2" d="M3 ${j * 6 + 3}h18"/>`)}
      </g>`;
    });
    return `${hotels}<g fill="${p.textPrimary}">
      ${[633, 698, 782].map(x => `<path transform="translate(${x} 38)" d="M0 33V0h4v33ZM2 0l-17 5 6-7 9-1-9-10 9 3 3 7 8-9 5 1-8 9 8 1 6 7-15-5 6 9Z"/>`).join("")}
    </g>`;
  }
  if (scene === "torshavn") {
    return repeat(6, i => `<g transform="translate(${594 + i * 40} ${i % 2 ? 41 : 33})">
      <path fill="${i % 2 ? p.surface : p.accentAlt}" d="M0 27V0h35v27Z"/>
      <path fill="${p.textPrimary}" d="M-3 1l20-18L38 1Z"/>
      <path fill="${p.accent}" d="M-5 0l22-20L40 0h-6L17-14 1 0Z"/>
      <path fill="${p.ledSecondary}" d="M6 8h6v8H6Zm16 0h6v8h-6Z"/>
    </g>`);
  }
  return `<g transform="translate(666 0)">
    <path class="beacon" d="M-169 4v37L5 24v-4Z" fill="url(#beam)"/>
    <path fill="${p.textPrimary}" d="M4 27h14v17h2v14H2V44h2Z"/>
    <path fill="${p.accent}" d="M4 34h14v7H4Zm-4-9h22v4H0Zm2-8v-3h4v-3h4V7h2v4h4v3h4v3Z"/>
    <path fill="${p.ledSecondary}" d="M5 18h12v7H5Z"/>
    <path fill="${p.surfaceAlt}" d="M9 50h4v8H9Z"/>
  </g>`;
}

function coastal(p, dark, random, scene) {
  const shadow = dark ? p.bg : p.border;
  const waves = repeat(56, () =>
    `<rect class="wave" x="${random(810)}" y="${57 + random(26)}" width="${3 + random(20)}" height="2" style="animation-delay:-${random(40) / 10}s" fill="${random(2) ? p.glow : p.accent}"/>`
  );
  return `<defs><linearGradient id="beam">
      <stop stop-color="${p.accentAlt}" stop-opacity="0"/><stop offset="1" stop-color="${p.ledSecondary}"/>
    </linearGradient></defs>
    ${scene === "ushuaia" ? `<g transform="scale(1 .65)">${mountains(p)}</g>` : ""}
    <path fill="${p.border}" opacity=".72" d="M0 55V24h32v8h37v-3h21v7h27v5h43v6h39v4h30v4Zm540 0v-5h50v-6h28v-6h80v-4h39v-8h33v-6h50v35Z"/>
    <path fill="${shadow}" d="M0 64V34h42v7h21v5h37v4h33v6h75v8Z"/>
    ${repeat(20, (i) => `<rect x="${3 + i * 6}" y="${41 + Math.floor(i / 5) * 4}" width="3" height="2" fill="${p.ledSecondary}"/>`)}
    <rect y="55" width="820" height="29" fill="${p.surfaceAlt}"/>
    <path d="M0 55h820" stroke="${p.accentAlt}" opacity=".7" stroke-width="2"/>
    ${waves}
    <path fill="${p.textPrimary}" d="M326 64h12V43h-2v5h-3v5h-3v5h-4Zm15 0h8v-5h-3v-5h-2v-5h-3Z"/>
    <path fill="${p.accent}" d="M322 66h31l-5 5h-21Z"/>
    <path fill="${shadow}" d="M580 83v-8h19v-6h33v-7h22v-5h75v6h45v-6h46v26Z"/>
    ${coastalLandmark(p, scene, random)}`;
}

function mountains(p) {
  const peaks = [[-15, 26], [85, 14], [206, 30], [300, 9], [454, 28], [564, 14], [704, 24], [811, 8]];
  return peaks.map(([x, y]) => `<g transform="translate(${x} ${y})">
    <path fill="${p.border}" d="M-116 80L0 0 108 80Z"/>
    <path fill="${p.glow}" opacity=".68" d="M0 0l108 80H-29l41-49Z"/>
    <path fill="#edfaff" d="M-34 24L0 0 33 25 12 16 7 24-3 12-16 22-16 15Z"/>
  </g>`).join("");
}

function alpine(p, dark, random, scene) {
  const forest = repeat(62, (i) => {
    const y = 39 + random(28);
    const color = i % 2 ? p.surfaceAlt : (dark ? p.bg : p.border);
    return `<path transform="translate(${i * 14} ${y})" fill="${color}" d="M0 0l9 15H5l9 12H7l11 15v8h-36v-8l11-15h-7l9-12h-4Z"/>`;
  });
  const lights = repeat(205, i => {
    const edge = Math.round(15 + 8 * Math.sin(i / 16) + 5 * Math.sin(i / 7));
    const h = 14 + random(16);
    return `<rect x="${i * 4}" y="${edge - h}" width="4" height="${h}" opacity=".${4 + random(6)}"/>`;
  });
  return `<defs><linearGradient id="aurora" x2="0" y2="1">
      <stop stop-color="${p.accent}" stop-opacity="0"/>
      <stop offset=".8" stop-color="${p.accentAlt}"/>
      <stop offset="1" stop-color="${p.accentAlt}" stop-opacity="0"/>
    </linearGradient></defs>
    <g fill="url(#aurora)" opacity="${dark ? .88 : .32}"><g class="pulse">${lights}</g></g>
    ${mountains(p)}${forest}
    ${scene === "davos" ? `<g transform="translate(645 0)">
      <path fill="${p.surface}" stroke="${p.border}" stroke-width="2" d="M0 80V41h19v19h39v20Z"/>
      <path fill="${p.textPrimary}" d="M-2 42L10 8l12 34Zm22 18v-8h33l7 8Z"/>
      <circle cx="10" cy="49" r="5" fill="${p.ledSecondary}"/>
      <path d="M9 46v3h4" stroke="${p.bg}" fill="none"/>
      <path d="M6 79V67h7v12Zm24-7v-6h5v6Zm12 0v-6h5v6Z" fill="${p.ledPrimary}"/>
    </g>` : ""}
    <path fill="${p.surface}" d="M0 80h136v-4h142v4h233v-6h43v5h266v6H0Z"/>`;
}

export function renderFooter(state) {
  const { palette: p, world, theme } = state;
  const random = randomSequence(411);
  const dark = theme === "dark";
  const scene = world === "city" ? city(p, random, state.scene)
    : world === "alpine" ? alpine(p, dark, random, state.scene)
    : coastal(p, dark, random, state.scene);
  const status = (state.station ?? world).toUpperCase();
  return svg({
    width: 820, height: 110, scale: 10,
    title: `idanbot.me · ${status} · ${p.name}`, css,
    body: `<defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="${p.bg}"/><stop offset=".72" stop-color="${p.glow}"/><stop offset="1" stop-color="${p.accentAlt}"/>
      </linearGradient>
      <clipPath id="frame"><rect width="820" height="110" rx="7"/></clipPath>
    </defs>
    <g clip-path="url(#frame)">
      <rect width="820" height="84" fill="url(#sky)"/>
      <g shape-rendering="crispEdges">${scene}</g>
      ${weatherLayer(state, 820, 84)}
      <rect y="83" width="820" height="27" fill="${p.bg}"/>
      <path d="M0 83h820" stroke="${p.border}"/>
      <g font-size="11.5" fill="${p.textSecondary}">
        <text x="14" y="101"><tspan fill="${p.accent}" font-weight="700">&gt;_ idanbot.me</tspan> · ${status}</text>
        <text x="806" y="101" text-anchor="end">THEME: <tspan fill="${p.textPrimary}">${p.name.toUpperCase()}</tspan></text>
      </g>
    </g>
    <rect x=".75" y=".75" width="818.5" height="108.5" rx="7" fill="none" stroke="${p.border}" stroke-width="1.5"/>`,
  });
}
