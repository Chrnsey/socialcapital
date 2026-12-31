// ===========================================================================
// Turns the "Site design" page in the CMS into CSS.
//
// Used by build.mjs (writes css/design.css, loaded after site.css on every
// page) and by the CMS preview. Every option is a choice from a short list,
// plus two colours. Anything left at its default writes nothing, so site.css
// stays the single source for how the site looks out of the box.
//
// The two colours are only ever a starting point. The darker, paler and
// dark-mode versions are worked out here, and buttons and links use a version
// that is dark enough to read. Picking a pale yellow gives a readable site
// with yellow in it, not yellow writing on white.
// ===========================================================================
const FONTS = {
  "source-serif": "'Source Serif 4', Georgia, serif",
  "public-sans": "'Public Sans', sans-serif",
  georgia: "Georgia, 'Times New Roman', serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  verdana: "Verdana, Geneva, sans-serif",
};
const TEXT = { small: "94%", large: "108%", largest: "116%" };
const HEADINGS = { small: "0.86", large: "1.16", largest: "1.32" };
const SPACE = { tight: "0.65", roomy: "1.35" };
const WIDTH = { narrow: "760px", wide: "1120px" };
const CORNERS = { square: ["0", "0"], round: ["14px", "10px"] };

const DEFAULT_MAIN = "#0E9A63";
const DEFAULT_SECOND = "#C9731B";

// --- colour arithmetic -----------------------------------------------------
const isHex = (h) => /^#[0-9a-f]{6}$/i.test(h || "");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (a, b, t) => hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * t));
function luminance(h) {
  const [r, g, b] = rgb(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
// Step towards black or white until it reads against the background.
function until(colour, towards, background, ratio) {
  let c = colour;
  for (let t = 0; t <= 1 && contrast(c, background) < ratio; t += 0.04) c = mix(colour, towards, t);
  return c;
}

function shades(name, colour) {
  const deep = until(mix(colour, "#000000", 0.12), "#000000", "#F1F0EC", 4.6);
  const darkMain = until(colour, "#FFFFFF", "#1E2021", 6);
  return {
    light: { [name]: colour.toUpperCase(), [`${name}-deep`]: deep, [`${name}-tint`]: mix(colour, "#FFFFFF", 0.91) },
    dark: { [name]: darkMain, [`${name}-deep`]: mix(darkMain, "#FFFFFF", 0.2), [`${name}-tint`]: mix(colour, "#17181A", 0.84) },
  };
}

export function designCss(d = {}) {
  const root = {};
  const dark = {};
  if (FONTS[d.heading_font] && d.heading_font !== "source-serif") root["font-heading"] = FONTS[d.heading_font];
  if (FONTS[d.body_font] && d.body_font !== "public-sans") root["font-body"] = FONTS[d.body_font];
  if (HEADINGS[d.heading_size]) root["heading-scale"] = HEADINGS[d.heading_size];
  if (SPACE[d.spacing]) root.space = SPACE[d.spacing];
  if (WIDTH[d.page_width]) root["content-width"] = WIDTH[d.page_width];
  if (CORNERS[d.corners]) [root.radius, root["radius-small"]] = CORNERS[d.corners];

  for (const [name, value, standard] of [
    ["green", d.main_colour, DEFAULT_MAIN],
    ["ochre", d.second_colour, DEFAULT_SECOND],
  ]) {
    if (!isHex(value) || value.toUpperCase() === standard) continue;
    const s = shades(name, value);
    Object.assign(root, s.light);
    Object.assign(dark, s.dark);
  }

  const vars = (o) => Object.entries(o).map(([k, v]) => `  --${k}: ${v};`).join("\n");
  let css = "/* Written by build.mjs from content/design.json. Change it in the CMS, under Site design. */\n";
  if (Object.keys(root).length) css += `:root {\n${vars(root)}\n}\n`;
  if (Object.keys(dark).length) {
    css += `:root[data-theme="dark"] {\n${vars(dark)}\n}\n`;
    css += `@media (prefers-color-scheme: dark) {\n:root:not([data-theme="light"]) {\n${vars(dark)}\n}\n}\n`;
  }
  if (TEXT[d.text_size]) css += `html { font-size: ${TEXT[d.text_size]}; }\n`;
  return css;
}

// "light" or "dark" pins the whole site; anything else follows the visitor's
// own phone or computer setting.
export const designTheme = (d = {}) => (["light", "dark"].includes(d.theme) ? d.theme : "");
