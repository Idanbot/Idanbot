import { randomSequence, repeat, svg } from "./svg.mjs";
import { weatherCss, weatherLayer } from "./weather-layer.mjs";

const css = `${weatherCss}
  @keyframes rail { from { transform:translateX(-110px) } to { transform:translateX(820px) } }
  @keyframes hoist { to { transform:translateX(-18px) } }
  @keyframes beacon { 0%,100% { opacity:.12 } 40% { opacity:.9 } }
  @keyframes shimmer { 0%,100% { opacity:.12 } 50% { opacity:.9; transform:translateX(5px) } }
  .beacon { animation:beacon 6s ease-in-out infinite }
  .wave { animation:shimmer 4s ease-in-out infinite }`;

function sceneSeed(name) {
  if (!name) return 411;
  let h = 411;
  for (const ch of name) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return h;
}

function auroraBand(p, random, dark) {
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
    <g fill="url(#aurora)" opacity="${dark ? .86 : .28}"><g class="pulse">${lights}</g></g>`;
}

function city(p, random, scene) {
  if (scene === "jerusalem") return oldCity(p, random);
  const cityRand = randomSequence(sceneSeed(scene));
  const skyline = repeat(42, (i) => {
    const x = i * 20;
    const y = Math.max(19 + cityRand(42), i >= 26 && i <= 30 ? 43 : 0);
    return `<path fill="${p.border}" opacity=".55" d="M${x} 84V${y}h${17 + cityRand(15)}V84Z"/>`;
  });
  const towers = repeat(27, (i) => {
    const behindTower = scene && i >= 17 && i <= 19;
    const y = behindTower ? 65 : ([4, 18, 22].includes(i) ? 15 : 29 + cityRand(35));
    const rows = Math.floor((80 - y) / 7);
    const windows = repeat(rows * 4, (j) => {
      if (cityRand(3) === 0) return "";
      const blink = cityRand(6) === 0 ? `class="pulse" style="animation-delay:-${cityRand(35) / 10}s"` : "";
      return `<rect ${blink} x="${4 + j % 4 * 6}" y="${y + 5 + Math.floor(j / 4) * 7}" width="3" height="3" fill="${cityRand(3) ? p.ledPrimary : p.ledSecondary}"/>`;
    });
    return `<g transform="translate(${i * 31} 0)">
      <path fill="${p.surface}" d="M0 84V${y}h27v4h3V84Z"/>
      <path fill="${p.bg}" d="M0 84V${y}h26V84Z"/>
      ${y < 32 ? `<path fill="${p.bg}" d="M5 ${y}v-4h7v-7h2v7h6v4Z"/><rect class="pulse" x="11" y="${y - 12}" width="4" height="2" fill="${p.accentAlt}"/>` : ""}
      ${windows}
    </g>`;
  });
  const landmarks = {
    dubai: `<path fill="${p.bg}" stroke="${p.accent}" d="M-14 84V63h4V50h4V33h3V19h3V4h1v21h3v14h3v17h5v12h3v16"/>
      <path d="M0 32v48m-5-25v22m11-13v16" stroke="${p.ledPrimary}" stroke-width="2"/>`,
    "new-york": `<path fill="${p.bg}" stroke="${p.accent}" d="M-18 84V54h4V35h4v-8h5v-8h4V4h2v15h4v8h5v8h4v19h4v30"/>
      <path stroke="${p.ledSecondary}" stroke-width="3" d="M-8 31H8M-12 37h24M0 17v10"/>
      ${repeat(5, i => `<path stroke="${p.ledPrimary}" stroke-dasharray="3 2" d="M${i * 5 - 10} 42v39"/>`)}`,
    sapporo: `
    <path d="M-1 6h2v25h-2Zm-5 26h4v18l-14 22h-6l16-25Zm8 0h4v15l16 25h-6L2 50Z"/>
    <path d="M-11 25h22v9h-22Zm-3 24h26v6h-26Z"/>
    <path d="M-9 29h18M-12 52h24M-6 36l11 10M5 36l-11 10" stroke="${p.ledPrimary}" stroke-width="2"/>`,
  };
  if (!landmarks[scene]) return skyline + towers;
  const train = scene === "sapporo" ? `<path d="M0 77h820" stroke="${p.textSecondary}" stroke-width="2"/>
    <g fill="${p.textSecondary}"><g style="animation:rail 27s linear -9s infinite">
      ${repeat(3, i => `<g transform="translate(${i * 35} 68)">
        <path d="M0 0h30l4 4v4H0Z"/>
        <path d="M3 3h26" stroke="${p.bg}" stroke-width="3" stroke-dasharray="4 2"/>
        <path d="M0 6h33" stroke="${p.accentAlt}"/>
      </g>`)}
    </g></g>` : "";
  return skyline + towers + `<g transform="translate(572 0)" fill="${p.accentAlt}">
    ${landmarks[scene]}
    <rect class="pulse" x="-2" y="4" width="4" height="4" fill="${p.ledSecondary}"/>
  </g>${train}`;
}

function kyoto(p, random, dark, season) {
  const tile = dark ? p.bg : p.textPrimary;
  const timber = dark ? p.surface : p.textSecondary;
  const leaves = { spring: "#eaa4b5", summer: "#548463", autumn: "#ca633b", winter: "#b4cbdf" }[season];
  const roofs = repeat(27, i => {
    const x = i * 31;
    const y = 53 + random(12) + (Math.abs(x - 625) < 60 ? 13 : 0);
    return `<g transform="translate(${x} ${y})">
      <path fill="${timber}" d="M0 0h32v31H0Z"/>
      <path fill="${tile}" d="M-4 2l8-6v-2h21v2l10 6h-5v2H0V2Z"/>
      <path stroke="#ffcf8a" stroke-width="5" stroke-dasharray="3 2" opacity="${i % 3 ? .8 : .35}" d="M5 9h18"/>
    </g>`;
  });
  const trees = [0, 56, 364, 568, 701, 804].map((x, i) => `<g transform="translate(${x} ${i % 2 ? 70 : 63})">
    <path fill="${tile}" d="M-26 21V3h6v-7h10v-6H2v5h12v7h9v19Z"/>
    <path fill="${leaves}" opacity=".8" d="M-22-1v-3h4v-3h5v2h4v-6h5v-2h6v4h6v3h6v3h5v4h-7v-3H6v3H0v-5h-6v3h-4v3h-7v-3Z"/>
  </g>`).join("");

  // Keep the floors connected behind the eaves, with a steeper crown on the top tier.
  const tiers = repeat(5, i => {
    const half = 8 + i;
    const span = 16 + i * 2;
    const peak = i === 0 ? -10 : -5;
    return `<g transform="translate(0 ${24 + 11 * i})">
      <rect x="-${half}" width="${half * 2}" height="13" fill="#813c2d"/>
      <path stroke="#ffd68a" stroke-width="4" stroke-dasharray="2 2" d="M-${half - 2} 5h${2 * half - 4}"/>
      <path stroke="${tile}" stroke-width="2" d="M-${half + 2} 8h${2 * half + 4}"/>
      <g transform="scale(${span / 20} 1)">
        <path fill="${tile}" d="M0 ${peak}Q10 0 20-3l-4 5h-32l-4-5Q-10 0 0 ${peak}Z"/>
        <path fill="none" stroke="${p.textSecondary}" opacity=".6" d="M-20-3Q-10 0 0 ${peak}Q10 0 20-3"/>
        <path stroke="#e09955" d="M-17 2h34"/>
      </g>
    </g>`;
  });
  return `<path fill="${p.border}" opacity=".7" d="M0 15L57 24 102 17 238 36 310 26 365 33 461 17 568 38 637 46 746 24 820 15V84H0Z"/>
    <path fill="${timber}" opacity=".56" d="M0 34L86 44 167 30 242 48 296 41 422 53 506 37 614 59 737 46 820 31V84H0Z"/>
    ${roofs}${trees}
    <g id="yasaka-pagoda" transform="translate(642 0)" fill="${tile}">
      <path fill="${p.textSecondary}" d="M-1 4h2v11h-2ZM-2 6h4v1h-4Zm0 3h4v1h-4Zm-1 3h6v1h-6Z"/>
      <rect x="-1" y="3" width="2" height="2" fill="#ffc778"/>
      ${tiers}
      <path d="M-13 80v-2h26v2h5v3h-36v-3Z"/>
    </g>
    <path fill="${tile}" d="M0 83V73l43 4 61-6 64 8 63-6 102 4 75-7 126 8 108 2 96-4 82-8v15Z"/>`;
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
  if (scene === "haifa") {
    return `<g stroke="${p.textPrimary}" stroke-width="2" fill="none" transform="translate(149 14)">
      <path d="M-4 36V14L4 0l33 14H-8L4 0l3 36m-11-9H7"/>
      <g style="animation:hoist 13s ease-in-out infinite alternate">
        <path d="M29 14v18"/>
        <rect x="22" y="32" width="14" height="6" fill="${p.accentAlt}" stroke="none"/>
      </g>
    </g><g transform="translate(684 0)">
      <path fill="${p.surface}" d="M-28 58V32h56v26Z"/>
      <path fill="${p.ledSecondary}" d="M-24 32v-6h4v-7h5v-5h9v-3h5V5h2v6h5v3h9v5h5v7h4v6Z"/>
      <path stroke="${p.accent}" stroke-width="15" stroke-dasharray="4 4" d="M-22 44h44"/>
      ${repeat(4, i => `<path stroke="${p.ledSecondary}" stroke-width="3" d="M-${30 + i * 12} ${55 + i * 7}h${60 + i * 24}"/>`)}
    </g>`;
  }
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

function coastal(p, dark, random, scene, lighting, weather) {
  const shadow = dark ? p.bg : p.border;
  const waves = repeat(56, () =>
    `<rect class="wave" x="${random(810)}" y="${57 + random(26)}" width="${3 + random(20)}" height="2" style="animation-delay:-${random(40) / 10}s" fill="${random(2) ? p.glow : p.accent}"/>`
  );
  // Show aurora borealis / australis on clear high-latitude nights (Tórshavn 62°N, Ushuaia 54.8°S).
  const highLat = ["torshavn", "ushuaia"].includes(scene);
  const showAurora = highLat && lighting?.mode === "dark" && ["clear", "partly_cloudy"].includes(weather);
  return `<defs><linearGradient id="beam">
      <stop stop-color="${p.accentAlt}" stop-opacity="0"/><stop offset="1" stop-color="${p.ledSecondary}"/>
    </linearGradient></defs>
    ${showAurora ? auroraBand(p, randomSequence(sceneSeed(scene) ^ 7), dark) : ""}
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
  // Generic alpine fallback keeps the northern aurora; Davos (46.8°N) gets a clean alpine sky.
  return `${scene === "davos" ? "" : auroraBand(p, random, dark)}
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
  const scene = state.scene === "kyoto" ? kyoto(p, random, dark, state.clock.season)
    : world === "city" ? city(p, random, state.scene)
    : world === "alpine" ? alpine(p, dark, random, state.scene)
    : coastal(p, dark, random, state.scene, state.lighting, state.weather);
  const { country, sunset, local } = state.clock;
  const status = [state.station ?? world, country].filter(Boolean).join(" / ").toUpperCase();
  const fields = [
    sunset && `SUNSET ${sunset}`,
    `LOCAL ${local}`,
    state.wind != null ? `${Math.round(state.wind)} KM/H` : null,
    state.temp == null ? null : `${Math.round(state.temp)}°C`,
  ].filter(Boolean);
  const [zenith, horizon] = state.lighting.sky;
  return svg({
    width: 820, height: 110, scale: 2,
    title: `${status} · ${state.phase.toUpperCase()} · ${fields.join(" · ")}`, css,
    body: `<defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="${zenith}"/><stop offset=".62" stop-color="${horizon}"/><stop offset="1" stop-color="${p.glow}"/>
      </linearGradient>
      <clipPath id="frame"><rect width="820" height="110" rx="7"/></clipPath>
    </defs>
    <g clip-path="url(#frame)">
      <rect width="820" height="84" fill="url(#sky)"/>
      <g shape-rendering="crispEdges">${scene}</g>
      ${weatherLayer(state, 820, 84)}
      <rect y="83" width="820" height="27" fill="${p.bg}"/>
      <path d="M0 83h820" stroke="${p.border}"/>
      <g font-size="13" fill="${p.textSecondary}">
        <text x="14" y="101"><tspan fill="${p.accent}" font-weight="700">&gt;_</tspan> <tspan fill="${p.textPrimary}">${status}</tspan> · ${state.phase.toUpperCase()}</text>
        <text x="806" y="101" text-anchor="end">${fields.join("   ·   ")}</text>
      </g>
    </g>
    <rect x=".75" y=".75" width="818.5" height="108.5" rx="7" fill="none" stroke="${p.border}" stroke-width="1.5"/>`,
  });
}
