// ===========================================================================
// Turns a page's list of sections into HTML.
//
// Two things use this one file, so what the CMS previews is what goes live:
//   build.mjs          writes the result into the page on every deploy
//   admin/index.html   draws the live preview beside the CMS form
//
// A page is a list. Each entry has a `type` and, optionally, a `look`
// (text size, position, background, columns). Hidden sections, and sections
// with nothing in them, produce nothing at all - no gap, no empty heading.
//
// Nothing here contains any wording. Every visible word comes from content/.
// ===========================================================================

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const has = (v) => typeof v === "string" && v.trim() !== "";
const list = (v) => (Array.isArray(v) ? v : []);
const oneOf = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);

// A link typed or picked in the CMS. Anything that is not an ordinary address
// is dropped rather than published.
function href(button) {
  const raw = has(button.url) ? button.url.trim() : button.page || "";
  if (raw === "#more") return raw;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(raw)) return raw;
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(raw) && !/\.html/.test(raw)) return "https://" + raw;
  return /^[\w./-]+$/.test(raw) ? "/" + raw : "";
}

function buttons(items) {
  const out = list(items)
    .filter((b) => b && has(b.label) && href(b))
    .map((b) => `<a href="${esc(href(b))}" class="${b.style === "quiet" ? "text-link" : "btn"}">${esc(b.label)}</a>`)
    .join("\n    ");
  return out;
}

function lookClasses(look = {}) {
  const c = [];
  const size = oneOf(look.text_size, ["small", "large"], "");
  if (size) c.push(`is-${size}`);
  if (look.position === "centre") c.push("is-centre");
  if (look.background === "tinted") c.push("is-tinted");
  if (look.background === "plain") c.push("is-plain");
  return c;
}

const cls = (...names) => names.flat().filter(Boolean).join(" ");
const cols = (look, fallback) => `cols-${oneOf(String(look?.columns || ""), ["1", "2", "3"], fallback)}`;

function heading(s, tools) {
  return (has(s.tag) ? `\n  <p class="section-tag">${esc(s.tag)}</p>` : "") +
    (has(s.title) ? `\n  <h2>${esc(s.title)}</h2>` : "") +
    (has(s.body) ? `\n  <div class="section-body">${tools.md(s.body)}</div>` : "");
}

const TYPES = {
  opening(s, tools, id) {
    const acts = buttons(s.buttons);
    if (!has(s.title) && !has(s.body) && !acts) return "";
    return `<section class="${cls("hero hero--flush", lookClasses(s.look))}"${id}>` +
      (has(s.kicker) ? `\n  <p class="hero-kicker">${esc(s.kicker)}</p>` : "") +
      (has(s.title) ? `\n  <h1>${esc(s.title)}</h1>` : "") +
      (has(s.body) ? `\n  ${tools.md(s.body)}` : "") +
      (acts ? `\n  <div class="hero-actions">\n    ${acts}\n  </div>` : "") +
      `\n</section>`;
  },

  text(s, tools, id) {
    const acts = buttons(s.buttons);
    if (!has(s.title) && !has(s.body) && !acts) return "";
    return `<section class="${cls("sec-text", lookClasses(s.look))}"${id}>${heading(s, tools)}` +
      (acts ? `\n  <div class="cta-group">\n    ${acts}\n  </div>` : "") +
      `\n</section>`;
  },

  cards(s, tools, id) {
    const items = list(s.items).filter((i) => i && (has(i.title) || has(i.body)));
    if (!items.length && !has(s.title) && !has(s.body)) return "";
    const boxed = s.card_style === "boxed" || s.card_style === "quotes";
    const textClass = s.card_style === "quotes" ? "card-text is-quote" : "card-text";
    const grid = items.map((i) => {
      const icon = has(i.icon) && tools.icon ? tools.icon(i.icon) : "";
      return boxed
        ? `\n    <div class="mentor-teaser">` +
            (has(i.marker) ? `\n      <div class="mentor-teaser-avatar">${esc(i.marker)}</div>` : "") +
            (icon ? `\n      <div class="card-icon">${icon}</div>` : "") +
            (has(i.title) ? `\n      <h3>${esc(i.title)}</h3>` : "") +
            (has(i.subtitle) ? `\n      <div class="role">${esc(i.subtitle)}</div>` : "") +
            (has(i.body) ? `\n      <div class="${textClass}">${tools.md(i.body)}</div>` : "") +
          `\n    </div>`
        : `\n    <div class="value-item">` +
            (icon ? `\n      <div class="card-icon">${icon}</div>` : "") +
            (has(i.title) ? `\n      <h3>${esc(i.title)}</h3>` : "") +
            (has(i.subtitle) ? `\n      <div class="role">${esc(i.subtitle)}</div>` : "") +
            (has(i.body) ? `\n      ${tools.md(i.body)}` : "") +
          `\n    </div>`;
    }).join("");
    const bare = !has(s.tag) && !has(s.title) && !has(s.body);
    return `<section class="${cls("sec-cards", bare && "is-bare", lookClasses(s.look))}"${id}>${heading(s, tools)}` +
      (items.length ? `\n  <div class="${cls("card-grid", cols(s.look, "3"))}">${grid}\n  </div>` : "") +
      (has(s.note) ? `\n  <p class="teaser-note">${esc(s.note)}</p>` : "") +
      `\n</section>`;
  },

  quote(s, tools, id) {
    if (!has(s.body)) return "";
    return `<section class="${cls("sec-quote", lookClasses(s.look))}"${id}>` +
      `\n  <blockquote class="quote-block">${tools.md(s.body)}</blockquote>` +
      (has(s.attribution) ? `\n  <p class="quote-attr">${esc(s.attribution)}</p>` : "") +
      `\n</section>`;
  },

  image(s, tools, id) {
    if (!has(s.image)) return "";
    const src = tools.asset ? tools.asset(s.image) : s.image;
    return `<section class="${cls("sec-image", lookClasses(s.look))}"${id}>` +
      `\n  <figure>\n    <img src="${esc(src)}" alt="${esc(s.alt || "")}" loading="lazy">` +
      (has(s.caption) ? `\n    <figcaption>${esc(s.caption)}</figcaption>` : "") +
      `\n  </figure>\n</section>`;
  },

  facts(s, tools, id) {
    const items = list(s.items).filter((i) => i && (has(i.figure) || has(i.label)));
    if (!items.length) return "";
    return `<section class="${cls("sec-facts", lookClasses(s.look))}"${id}>` +
      `\n  <div class="${cls("card-grid", cols(s.look, "3"))}">` +
      items.map((i) => `\n    <div class="fact">` +
        (has(i.figure) ? `<strong>${esc(i.figure)}</strong>` : "") +
        (has(i.label) ? `<span>${esc(i.label)}</span>` : "") + `</div>`).join("") +
      `\n  </div>\n</section>`;
  },

  buttons(s, tools, id) {
    const acts = buttons(s.buttons);
    return acts
      ? `<section class="${cls("sec-buttons", lookClasses(s.look))}"${id}>\n  <div class="cta-group">\n    ${acts}\n  </div>\n</section>`
      : "";
  },
};

// tools.md    markdown to HTML (marked, in both places)
// tools.icon  icon name to <svg> (optional)
// tools.asset path to a usable image address (the CMS preview needs this)
export function renderSections(sections, tools) {
  let moreUsed = false;
  return list(sections).map((s) => {
    if (!s || s.hidden || !TYPES[s.type]) return "";
    // "Further down this page" lands on the first section with a heading.
    const wantsId = !moreUsed && s.type !== "opening" && has(s.title);
    const html = TYPES[s.type](s, tools, wantsId ? ` id="more"` : "");
    if (html && wantsId) moreUsed = true;
    return html.trim();
  }).filter(Boolean).join("\n\n");
}
