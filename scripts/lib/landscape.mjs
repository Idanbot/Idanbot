import masks from "../../config/scene-masks.json" with { type: "json" };
import { randomSequence, repeat } from "./svg.mjs";

export const landscapeCss = `
  @keyframes crossing { from {transform:translateX(-35px)} to {transform:translateX(128px)} }
  @keyframes tram { to {transform:translate(670px,122px)} }
  @keyframes mistRoll { from {transform:translateX(-90px)} to {transform:translateX(105px)} }
  @keyframes flight { to {transform:translate(970px,-37px)} }
  @keyframes jet { 0%,100% {transform:scaleY(.22)} 42% {transform:scaleY(1)} 70% {transform:scaleY(.58)} }
  @keyframes sweep { 0%,75%,100% {opacity:.04} 88% {opacity:.82} 95% {opacity:.12} }
  @keyframes driftLeaf {
    0% {transform:translate(0,0);opacity:0}
    15% {opacity:.95} 34% {transform:translate(34px,83px)}
    65% {transform:translate(20px,170px);opacity:.7}
    100% {transform:translate(69px,270px);opacity:0}
  }
  .jet {transform-origin:bottom;transform-box:fill-box;animation:jet 4s ease-in-out infinite}
  .crossing {animation:crossing 17s linear infinite}
  .haze {animation:mistRoll 28s ease-in-out infinite alternate}`;

function wink(x, y, color, delay = 0) {
  return `<g transform="translate(${x} ${y})" fill="${color}" style="animation:sweep 4s linear -${delay}s infinite">
    <circle r="6" opacity=".2"/><rect x="-2" y="-2" width="4" height="4"/>
  </g>`;
}

function ripples(x, y) {
  return repeat(9, i => `<path class="pulse" style="animation-delay:-${i * .39}s" opacity=".6"
    d="M${x + i * 47 % 112} ${y + i * 19 % 38}h${5 + i % 5 * 2}" stroke="#ffeacc" stroke-width="1.5"/>`);
}

function kyoto(season) {
  const lights = wink(1253, 284, "#ffc65c") + wink(1191, 330, "#ffb047", 2);
  if (season !== "spring" && season !== "autumn") return lights;
  const color = season === "spring" ? "#ffb2d6" : "#ed7832";
  return lights + repeat(14, i => `<g transform="translate(${270 + (i * 71) % 226} ${78 + i * 15 % 71})">
    <path fill="${color}" stroke="#fff4ca" stroke-width=".6" d="M0 0l6 2v3H2Z"
      style="animation:driftLeaf ${8 + i % 4}s ease-in-out -${i * 1.31}s infinite"/>
  </g>`);
}

// Positions use the workstation viewBox; the glass mask also clips moving objects.
function landmark({ scene, clock, lighting }) {
  const lit = lighting.mode === "dark";
  const anchor = masks.landmarks[scene]?.[clock.season];
  switch (scene) {
    case "haifa":
      return `<g transform="translate(604 ${anchor.shipY})" style="opacity:.92">
        <g style="animation:crossing 75s linear -40s infinite alternate">
          <path d="M-4 0h49l-6 5H2Z" fill="#222e43"/>
          <path d="M0 0v-4h10v4m2 0v-6h12v6m2 0v-4h7v4" fill="#aa4831"/>
          <path d="M35 0v-9h5v9" fill="#faf2d4"/>
          <path d="M-29 6h35m-18 3h13" stroke="#caedff" opacity=".6"/>
          ${wink(39,-10,"#ffcb67")}
        </g>
      </g>`;
    case "tel-aviv":
      return `<g transform="translate(322 350)">
        <g style="animation:crossing 56s ease-in-out -17s infinite alternate">
          <path fill="${lit ? "#d6dcee" : "#fff5e3"}" d="M-8 0L0-20V0ZM2 0V-16L9 0Z"/>
          <path d="M-12 2H12L8 6H-8Z" fill="#452b2c"/>
        </g>
      </g>${ripples(264,365)}`;
    case "jerusalem":
      return `<g class="haze" fill="#fff6e7" opacity="${lit ? .1 : .36}">
        <path d="M577 106h24v-4h24v-4h34v4h46v4h21v3H577Zm233-18h48v-4h38v3h24v3H810Z"/>
      </g>${wink(1190,286,"#ffe39a")}${wink(1321,302,"#ffbf69",1.8)}`;
    case "sapporo":
      return wink(anchor.towerX, anchor.antennaY, "#ff4433")
        + wink(anchor.towerX, anchor.deckY, "#ffc48f", 1.6);
    case "davos":
      return `<path d="M430 88l670 122" stroke="#293549" stroke-width="1.6" opacity=".7"/>
        <g transform="translate(430 88)"><g style="animation:tram 41s linear -19s infinite alternate">
          <path stroke="#243044" d="M-5-1L6 1M0 0v10" stroke-width="3"/>
          <path fill="#b74032" stroke="#232530" d="M-11 10H11L14 15v11l-4 3H-10l-4-3V15Z"/>
          <path d="M-10 14h8v8h-8Zm12 0h8v8H2Z" fill="${lit ? "#ffce78" : "#badaec"}"/>
        </g></g>`;
    case "kyoto": return kyoto(clock.season);
    case "dubai": {
      const [x, y] = anchor.spire;
      return `<g stroke="#c9f5ff" fill="none" opacity=".76">
        ${repeat(7, i => `<path class="jet" d="M1132 409q${i * 4 - 12} -${94 - Math.abs(i - 3) * 18} ${i * 9 - 27} 0"
          stroke-width="2" style="animation-delay:-${i * .22}s"/>`)}
      </g>${wink(x, y, "#ff794a")}${repeat(7, i => wink(x, y + 92 + i * 14, "#fff3c2", i * .14))}`;
    }
    case "new-york":
      return `<g transform="translate(257 ${anchor.roadY}) rotate(6)">
        ${repeat(4,i=>`<g class="crossing" style="animation-duration:9s;animation-delay:-${i * 2.24}s">
          <path fill="${i%2 ? "#ffe4ae" : "#ff825e"}" d="M0 0h4v2H0Zm6 0h3v2H6Z"/>
        </g>`)}
      </g>
      <g transform="translate(365 126)"><g style="animation:flight 62s linear -28s infinite">
        <path fill="${lit ? "#fbefd5" : "#40607b"}" d="M0 0h12l4 2H1l-3-6h2Zm7 1L3 5h4l4-4Z"/>
        ${wink(0,0,"#ff654e")}
      </g></g>`;
    case "ushuaia": {
      const [x, y] = anchor.beacon;
      return `<g transform="translate(${x} ${y})" style="animation:sweep 7s linear infinite">
        <path fill="#ffe69a" opacity="${lit ? .37 : .17}" d="M0 0l-245-36v56Z"/>
        <circle r="5" fill="#fffadb"/>
      </g>${ripples(264,399)}`;
    }
    case "torshavn":
      return `<g class="haze" fill="#e4f7fc" opacity=".19">
        <path d="M186 182q129-38 312-13t274 4q240-10 352 16Q510 166 186 182Z"/>
        <path d="M526 160q185-28 294-12t247-7l280 15Z"/>
      </g>${ripples(261,375)}`;
    default: return "";
  }
}

// Evergreen coastlines change warmth, not snow cover. Flowering and deciduous
// foregrounds sit on the sill side of the horizon, outside the pane.
function seasonDetail({ scene, clock: { season }, lighting }) {
  const warm = ["haifa", "tel-aviv", "jerusalem", "dubai"].includes(scene);
  const colors = {
    winter: warm ? ["#436d57","#86ae79","#e4cd98"] : ["#648398","#bed7eb","#f7fbff"],
    spring: ["#457044","#82ad57",scene === "kyoto" ? "#ffc8db" : "#fff5b0"],
    summer: warm ? ["#80753a","#cbb34d","#f9d17b"] : ["#285c3f","#679448","#fbd14a"],
    autumn: ["#884827","#c76128","#ffb44e"],
  }[season];
  const dark = lighting.mode === "dark";
  const tint = { winter: "#92c8ef", spring: "#fff3ba", summer: "#ffb135", autumn: "#e57735" }[season];
  const light = `<rect x="256" y="60" width="1128" height="408" fill="${tint}" opacity="${dark ? .025 : .055}"/>`;
  if (!["davos", "haifa", "jerusalem", "ushuaia", "torshavn"].includes(scene)) return light;
  if (scene === "davos" && season === "winter") return light;
  const random = randomSequence(773);
  const foliage = repeat(58, i => {
    const x = random(95);
    const height = Math.round((1 - x / 108) * (12 + random(31)));
    const top = i % 5 ? colors[1] : colors[2];
    return `<path stroke="${colors[0]}" stroke-width="2" d="M${x} 0v-${height}"/>
      <path fill="${top}" d="M${x} -${height}h4v3h-3v2h-3v-3h2Z"/>`;
  });
  return light + `<g transform="translate(300 468)" opacity="${dark ? .45 : .92}" shape-rendering="crispEdges">
    <path d="M0-19l90 19H0Z" fill="${colors[0]}"/>${foliage}
  </g>`;
}

export function landscape(state) {
  if (!state.scene) return "";
  return `<g id="landscape-${state.scene}" data-season="${state.clock.season}">${landmark(state)}${seasonDetail(state)}</g>`;
}
