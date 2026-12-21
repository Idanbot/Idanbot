export function escapeXml(value) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
}

export function repeat(count, draw) {
  return Array.from({ length: count }, (_, i) => draw(i)).join("");
}

// Keep particles and lit windows in the same places across CI reruns.
export function randomSequence(seed) {
  return (limit) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * limit);
  };
}

export function conditions({ weather, temp }) {
  const state = weather.replaceAll("_", " ").toUpperCase();
  return temp == null ? state : `${state} · ${Math.round(temp)}°C`;
}

export function svg({ width, height, scale = 1, title, css, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="still" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
<title id="title">${escapeXml(title)}</title>
<style>
  text { font-family: ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace }
  @keyframes pulse { 0%,100% { opacity:.35 } 50% { opacity:1 } }
  .pulse { animation:pulse 3.6s ease-in-out infinite }
  ${css}
  #still:target * { animation:none!important }
  @media (prefers-reduced-motion:reduce) { * { animation:none!important } }
</style>
${body}
</svg>\n`;
}
