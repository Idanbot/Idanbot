import { escapeXml, repeat, svg } from "./svg.mjs";
import { featuredProjects } from "./github-stats.mjs";

const css = `
  @keyframes bus { 0%,100% { opacity:.25 } 20%,45% { opacity:1 } }
  .bus { animation:bus 2.8s steps(1) infinite }
  .label { font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif }`;

const stackRows = [
  {
    group: "CLOUD",
    items: [
      ["AWS", "#FF9900"],
      ["GCP", "#4285F4"],
      ["Terraform", "#997AFF"],
      ["Kubernetes", "#5888FF"],
      ["Docker", "#2496ED"],
      ["Argo CD", "#EF7B4D"],
    ],
  },
  {
    group: "LANGS",
    items: [
      ["Rust", "#F18752"],
      ["Go", "#00ADD8"],
      ["TypeScript", "#4596E0"],
      ["Python", "#FFD343"],
      ["Java", "#F89820"],
      ["Linux", "#FCC624"],
    ],
  },
  {
    group: "DATA",
    items: [
      ["PostgreSQL", "#6699C7"],
      ["Redis", "#F45245"],
      ["ScyllaDB", "#6CD5E7"],
      ["MongoDB", "#47A248"],
      ["Kafka", "#9BA8B4"],
      ["RabbitMQ", "#FF6600"],
    ],
  },
];

function rackEar(p, x, height) {
  return `<g transform="translate(${x} 0)">
    <rect x="-18" y="1" width="36" height="${height - 2}" rx="6" fill="${p.surfaceAlt}" stroke="${p.border}"/>
    ${[22, height - 22].map((y) => `<g transform="translate(0 ${y})">
      <rect x="-11" y="-6" width="22" height="12" rx="6" fill="${p.bg}" stroke="${p.border}"/>
      <circle r="5" fill="${p.surfaceAlt}" stroke="${p.textSecondary}" stroke-opacity=".5"/>
      <path d="M-2.5 2.5l5-5" stroke="${p.textSecondary}" stroke-width="1.6"/>
    </g>`).join("")}
    ${repeat(7, (i) => `<rect x="-7" y="${54 + 9 * i}" width="14" height="3" rx="1.5" fill="${p.bg}"/>`)}
  </g>`;
}

function pillWidth(label) {
  let chars = 0;
  for (const c of label) chars += /[MWGDOQ]/.test(c) ? 7.0 : /[A-Z]/.test(c) ? 6.2 : /[ilI1.]/.test(c) ? 3.2 : 5.4;
  return Math.ceil(22 + chars);
}

function stackBay(p) {
  const rows = stackRows.map((row, rowIdx) => {
    const y = 46 + rowIdx * 35;
    let x = 109;
    const pills = row.items.map(([label, dot]) => {
      const w = pillWidth(label);
      const pill = `<g transform="translate(${x} ${y})">
        <rect width="${w}" height="23" rx="5" fill="${p.surface}" stroke="${p.border}" stroke-opacity=".8"/>
        <circle cx="9" cy="11.5" r="2.8" fill="${dot}"/>
        <text class="label" x="16.5" y="15.3" font-size="9.8" font-weight="600" fill="${p.textPrimary}">${escapeXml(label)}</text>
      </g>`;
      x += w + 5;
      return pill;
    }).join("");
    return `<text x="67" y="${y + 15}" font-size="9.5" font-weight="700" fill="${p.textSecondary}">${row.group}</text>${pills}`;
  }).join("");

  return `<rect x="57" y="13" width="466" height="148" rx="7" fill="${p.bg}" stroke="${p.border}"/>
    <circle cx="72" cy="29" r="3.2" fill="${p.accent}"/>
    <text x="82" y="33" font-size="11" font-weight="700" fill="${p.accent}">CORE STACK // INFRA &amp; RUNTIME</text>
    <text x="511" y="33" text-anchor="end" font-size="9.5" fill="${p.textSecondary}">GCP PCA · K8S · IAC</text>
    <path d="M67 38h445" stroke="${p.border}" stroke-opacity=".5"/>
    ${rows}`;
}

function projectsBay(p, projects) {
  const list = (projects?.length ? projects : featuredProjects).slice(0, 3);
  const items = list.map((proj, i) => {
    const y = 46 + i * 32;
    const meta = Number.isInteger(proj.stars) && proj.stars > 0
      ? `★${proj.stars} · ${proj.stack}`
      : proj.stack;
    return `<g transform="translate(544 ${y})">
      <rect width="206" height="26" rx="4" fill="${p.surface}" stroke="${p.border}" stroke-opacity=".7"/>
      <rect class="bus" x="7" y="10" width="5" height="5" rx="1" fill="${i === 1 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * .7}s"/>
      <text class="label" x="18" y="16.5" font-size="10.8" font-weight="600" fill="${p.textPrimary}">${escapeXml(proj.name)}</text>
      <text x="199" y="16" text-anchor="end" font-size="9.2" fill="${p.accentAlt}">${escapeXml(meta)}</text>
    </g>`;
  }).join("");

  const leds = repeat(12, (i) =>
    `<rect class="bus" x="${546 + i * 17}" y="148" width="11" height="4" rx="1.5" fill="${i % 4 === 3 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * .23}s"/>`
  );

  return `<rect x="533" y="13" width="228" height="148" rx="7" fill="${p.bg}" stroke="${p.border}"/>
    <circle class="pulse" cx="548" cy="29" r="3.2" fill="${p.ledPrimary}"/>
    <text x="558" y="33" font-size="11" font-weight="700" fill="${p.ledPrimary}">HOMELAB // REPOS</text>
    <path d="M544 38h206" stroke="${p.border}" stroke-opacity=".5"/>
    ${items}
    ${leds}`;
}

export function renderStackRack(state, github = {}) {
  const p = state.palette;
  const height = 174;
  return svg({
    width: 820, height, scale: 2,
    title: "Idanbot core stack and featured repositories", css,
    body: `<defs>
      <linearGradient id="rack-chassis" x2="0" y2="1">
        <stop stop-color="${p.surfaceAlt}"/><stop offset=".4" stop-color="${p.surface}"/><stop offset="1" stop-color="${p.surfaceAlt}"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="818" height="${height - 2}" rx="7" fill="url(#rack-chassis)" stroke="${p.border}" stroke-width="2"/>
    ${rackEar(p, 19, height)}${rackEar(p, 801, height)}
    <path d="M39 5h742" stroke="${p.textSecondary}" stroke-opacity=".23"/>
    <circle class="pulse" cx="47" cy="23" r="6" fill="${p.ledSecondary}" opacity=".22"/>
    <circle cx="47" cy="23" r="2.8" fill="${p.ledSecondary}"/>
    ${stackBay(p)}
    ${projectsBay(p, github.projects)}`,
  });
}
