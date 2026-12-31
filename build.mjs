// ===========================================================================
// Builds a real HTML file for every guide page.
//
// Why this exists: the guides are rendered in the browser from JSON, which
// means every /routes/*, /funding/* and /careers/* URL served Google the
// same empty template with the same title. Nine duplicate blank pages, and
// the best content on the site invisible to search.
//
// This runs on every deploy, so a CMS edit still ends up in the HTML.
// No dependencies - plain Node.
// ===========================================================================
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from "node:fs";
import { marked } from "marked";
import { renderSections } from "./js/sections.js";
import { designCss, designTheme } from "./js/design.js";

const SECTIONS = ["routes", "funding", "careers"];
const SITE = "https://socialcapital.ie";

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const paras = (t) =>
  String(t || "").split(/\n\s*\n/).filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");

// Every guide that exists right now. A "Read next" link to one that has been
// deleted in the CMS is left out of the page rather than sent to a dead end.
// The link itself stays in the JSON, so it comes back if the guide does.
const GUIDES = new Set(SECTIONS.flatMap((name) =>
  (JSON.parse(readFileSync(`content/${name}.json`, "utf8")).items || [])
    .map((item) => `/${name}/${item.slug}`)));
const dropped = new Set();
function alive(href) {
  const path = String(href || "").replace(/\.html$/, "");
  if (!SECTIONS.some((s) => path.startsWith(`/${s}/`)) || GUIDES.has(path)) return true;
  dropped.add(path);
  return false;
}

function body(item, section) {
  const facts = (item.facts || []).length
    ? `<dl class="fact-grid">${item.facts.map((f) =>
        `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>`
    : "";

  const routes = (item.routes || []).length
    ? `<h2>Ways in</h2><p class="pw-note">There is more than one. None of these is the "proper" one.</p>` +
      item.routes.map((r) =>
        `<div class="route"><div class="route-head"><h3>${esc(r.name)}</h3>` +
        (r.tag ? `<span class="route-tag">${esc(r.tag)}</span>` : "") +
        `</div>${paras(r.detail)}<dl class="route-facts">` +
        (r.duration ? `<div><dt>How long</dt><dd>${esc(r.duration)}</dd></div>` : "") +
        (r.cost ? `<div><dt>What it costs</dt><dd>${esc(r.cost)}</dd></div>` : "") +
        `</dl></div>`).join("")
    : "";

  const blocks = (item.blocks || [])
    .map((b) => `<h2>${esc(b.heading)}</h2>${paras(b.text)}`).join("");

  const myths = (item.myths || []).length
    ? `<h2>What people get wrong</h2>` + item.myths.map((m) =>
        `<div class="myth"><p class="myth-claim">“${esc(m.myth)}”</p>` +
        `<p class="myth-reality">${esc(m.reality)}</p></div>`).join("")
    : "";

  const links = (item.apply || []).length
    ? `<h2>Where to go next</h2><ul class="pw-links">` + item.apply.map((l) =>
        `<li><a href="${esc(l.url)}" rel="noopener">${esc(l.label)}</a></li>`).join("") + `</ul>`
    : "";

  const next = (item.related || []).filter((r) => alive(r.href));
  const related = next.length
    ? `<div class="related"><p class="pw-kicker">Read next</p><ul>` + next.map((r) =>
        `<li><a href="${esc(r.href)}">${esc(r.label)}</a></li>`).join("") + `</ul></div>`
    : "";

  return `<p class="pw-kicker">${esc(section.title || "")}` +
    (item.subtitle ? ` · ${esc(item.subtitle)}` : "") + `</p>` +
    `<h1>${esc(item.title)}</h1>` +
    `<p class="pw-summary">${esc(item.summary)}</p>` +
    facts + paras(item.body) + routes + blocks + myths + links + related +
    `<div class="pw-cta"><h2>Talk to someone who did it</h2>` +
    `<p>These pages tell you how it works. A person can tell you what it was ` +
    `actually like. Mentor profiles are open to registered schools.</p>` +
    `<a class="btn" href="/schools.html">How schools register</a></div>` +
    (item.checked
      ? `<p class="pw-checked">Information checked ${esc(item.checked)}. Requirements, ` +
        `fees and deadlines change — always confirm with the official sources ` +
        `linked above before making a decision.</p>`
      : "");
}

// A marker written into every page the build touches, so anyone can check
// whether the build actually ran - and how recently - with a single request:
//   curl -s https://socialcapital.ie/ | grep "built-by-build.mjs"
// If it is missing, the Cloudflare build command is not set and the HTML a
// crawler reads is whatever was last committed by hand.
const STAMP = `<!-- built-by-build.mjs ${new Date().toISOString()} -->`;
function stamp(html) {
  return html.replace(/<!-- built-by-build\.mjs [^>]*-->\n?/g, "")
             .replace("</head>", STAMP + "\n</head>");
}

// A warning at the very top of a generated file, where somebody opening it in
// an editor sees it before anything else.
//
// A note in a README is not a defence - nobody reads one before touching
// files. This is the thing that actually stops an afternoon's work being
// overwritten on the next deploy, because it is unmissable and it says where
// the real source is.
function warn(html, source) {
  const banner = [
    "<!-- ===========================================================",
    "     DO NOT EDIT THIS FILE.",
    "",
    `     It is generated by build.mjs from ${source}.`,
    "     Anything you change here is overwritten on the next build,",
    "     which runs automatically on every deploy.",
    "",
    `     Edit ${source} instead, then run: node build.mjs`,
    "     =========================================================== -->",
    "",
  ].join("\n");
  // After the doctype, not before it. A comment ahead of <!DOCTYPE html> is
  // legal and modern browsers cope, but nothing is gained by relying on that.
  const cleaned = html.replace(/(<!DOCTYPE html>\n)<!-- =+[\s\S]*?=+ -->\n+/i, "$1");
  return cleaned.replace(/(<!DOCTYPE html>\n)/i, `$1${banner}`);
}

const template = readFileSync("guide.html", "utf8");
let built = 0;

for (const name of SECTIONS) {
  const data = JSON.parse(readFileSync(`content/${name}.json`, "utf8"));
  const section = data.section || {};

  for (const item of data.items || []) {
    const title = `${item.title} — Social Capital`;
    const desc = (item.summary || "").slice(0, 300);
    const url = `${SITE}/${name}/${item.slug}`;

    let html = template
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta property="og:title" content="[^"]*">/,
               `<meta property="og:title" content="${esc(title)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/,
               `<meta property="og:url" content="${esc(url)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/,
               `<meta property="og:description" content="${esc(desc)}">`)
      // the real content, so a crawler sees it without running any JavaScript
      .replace(/(<div class="pw-wrap" id="guideDetail">)[\s\S]*?(<\/div>\s*<footer)/,
               `$1\n${body(item, section)}\n$2`);

    if (!/<meta name="description"/.test(html)) {
      html = html.replace("</head>",
        `<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${esc(url)}">\n</head>`);
    }

    // Written as routes/plc.html, not routes/plc/index.html: Cloudflare
    // Pages serves the former at /routes/plc exactly, while the latter is
    // 308-redirected to /routes/plc/ - a wasted hop that also would not match
    // our canonical URLs, sitemap or internal links.
    mkdirSync(name, { recursive: true });
    writeFileSync(`${name}/${item.slug}.html`, warn(stamp(html), `content/${name}.json and guide.html`));
    built++;
    console.log(`  ${name}/${item.slug}.html  —  ${esc(title)}`);
  }
}
console.log(`\n${built} guide pages prerendered`);
if (dropped.size) console.log(`  left out links to guides that no longer exist: ${[...dropped].join(", ")}`);

// A guide deleted in the CMS leaves its old page behind. Take it away, but
// only if it carries our own banner or stamp - never a file somebody wrote by hand.
for (const name of SECTIONS) {
  if (!existsSync(name)) continue;
  for (const f of readdirSync(name).filter((f) => f.endsWith(".html"))) {
    if (GUIDES.has(`/${name}/${f.slice(0, -5)}`)) continue;
    if (!/DO NOT EDIT THIS FILE|built-by-build\.mjs/.test(readFileSync(`${name}/${f}`, "utf8"))) continue;
    rmSync(`${name}/${f}`);
    console.log(`  removed ${name}/${f} - no longer in content/${name}.json`);
  }
}

// The sitemap's guide entries, from the same list. The rest is left alone.
{
  const xml = readFileSync("sitemap.xml", "utf8");
  const lines = xml.split("\n");
  const isGuide = (l) => SECTIONS.some((s) => l.includes(`<loc>${SITE}/${s}/`));
  const kept = lines.filter((l) => !isGuide(l) || [...GUIDES].some((g) => l.includes(`<loc>${SITE}${g}</loc>`)));
  const missing = [...GUIDES].filter((g) => !kept.some((l) => l.includes(`<loc>${SITE}${g}</loc>`)))
    .map((g) => `  <url><loc>${SITE}${g}</loc><priority>0.6</priority></url>`);
  kept.splice(kept.findIndex((l) => l.includes("</urlset>")), 0, ...missing);
  if (kept.join("\n") !== xml) writeFileSync("sitemap.xml", kept.join("\n"));
}

// ===========================================================================
// Pages made of sections. Each is a list in content/<name>.json that Jack
// adds to, hides and reorders in the CMS; js/sections.js draws it. The page
// needs no JavaScript to show its words.
// ===========================================================================
const SECTION_PAGES = { "index.html": "index" };

const iconWindow = {};
new Function("window", readFileSync("js/icons.js", "utf8"))(iconWindow);
const sectionTools = {
  md: (t) => marked.parse(String(t), { gfm: true }).trim(),
  icon: (name) => (iconWindow.SCIcons.has(name) ? iconWindow.SCIcons.svg(name) : ""),
};

for (const [page, key] of Object.entries(SECTION_PAGES)) {
  const data = JSON.parse(readFileSync(`content/${key}.json`, "utf8"));
  const drawn = renderSections(data.sections, sectionTools);
  if (!drawn) throw new Error(`${page} would come out empty. Check content/${key}.json.`);
  const html = readFileSync(page, "utf8");
  const slot = /(<!-- sections:[^>]*-->)[\s\S]*?(<!-- \/sections -->)/;
  if (!slot.test(html)) throw new Error(`${page} has lost its <!-- sections --> markers.`);
  writeFileSync(page, stamp(html.replace(slot, (_, a, b) => `${a}\n${drawn}\n${b}`)));
  console.log(`  ${page} — drawn from content/${key}.json`);
}

// ===========================================================================
// Second job: refresh the fallback text baked into each page's HTML.
//
// Each page carries a copy of its wording in the HTML so it never renders
// blank, then JavaScript swaps in the current version from the CMS. Visitors
// always see the current wording. Crawlers, which do not reliably run
// JavaScript, were reading whatever was baked in - which went stale the
// moment anything was edited in the CMS. Google was quoting copy nobody had
// used for weeks, including a claim that the service was free.
//
// This rewrites those fallbacks from the same JSON, on every deploy.
// ===========================================================================
const CONTENT_PAGES = {
  "schools.html": "schools",
  "mentors.html": "mentors",
  "businesses.html": "businesses",
  "members.html": "members",
};


// Finds each data-sc-list element, walks forward counting opening and closing
// tags of the same name until the depth returns to zero, and rebuilds the
// items between them from the <template>. Returns the html unchanged for any
// block it cannot make sense of, rather than guessing.
function rebuildLists(html, data, counted) {
  const open = /<(\w+)([^>]*?)data-sc-list="([^"]+)"([^>]*)>/g;
  let out = "";
  let last = 0;
  let m;

  while ((m = open.exec(html)) !== null) {
    const [tagFull, tag, , path] = m;
    const bodyStart = m.index + tagFull.length;

    // Walk to the matching close.
    const step = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "g");
    step.lastIndex = bodyStart;
    let depth = 1, closeStart = -1, closeEnd = -1, t;
    while ((t = step.exec(html)) !== null) {
      if (t[0].startsWith("</")) {
        depth--;
        if (depth === 0) { closeStart = t.index; closeEnd = step.lastIndex; break; }
      } else if (!t[0].endsWith("/>")) {
        depth++;
      }
    }
    if (closeStart === -1) continue;            // unbalanced; leave it alone

    const inner = html.slice(bodyStart, closeStart);
    const tpl = inner.match(/<template[^>]*data-sc-item[^>]*>([\s\S]*?)<\/template>/);
    const items = dig(data, path);
    if (!Array.isArray(items) || !tpl) continue;

    const built = items
      .map((it) => tpl[1].replace(/\{\{(\w+)\}\}/g, (_, k) => esc(it[k])))
      .join("");
    const next = tagFull + tpl[0] + built + html.slice(closeStart, closeEnd);

    out += html.slice(last, m.index) + next;
    last = closeEnd;
    open.lastIndex = closeEnd;
    counted();
  }

  return out + html.slice(last);
}

const dig = (obj, path) =>
  path.split(".").reduce((a, k) => (a == null ? undefined : a[k]), obj);

let refreshed = 0;
for (const [page, key] of Object.entries(CONTENT_PAGES)) {
  let html;
  try { html = readFileSync(page, "utf8"); } catch { continue; }
  const data = JSON.parse(readFileSync(`content/${key}.json`, "utf8"));
  let changes = 0;

  // data-sc-text / data-sc-html: replace the element's contents
  html = html.replace(
    /(<(\w+)([^>]*?)data-sc-(text|html)="([^"]+)"([^>]*)>)([\s\S]*?)(<\/\2>)/g,
    (whole, open, tag, pre, kind, path, post, inner, close) => {
      const value = dig(data, path);
      if (typeof value !== "string") return whole;
      const next = kind === "html" ? value : esc(value);
      if (next !== inner) changes++;
      return open + next + close;
    }
  );

  // data-sc-list: rebuild the fallback items from the <template>
  //
  // NOT a regex, and this is why. The obvious pattern for "everything up to
  // the closing tag" is a non-greedy [\s\S]*? followed by <\/tag>, and on a
  // <div> full of nested <div>s it stops at the FIRST </div> - which sits
  // inside the template. The template then fails to parse and the block is
  // returned untouched, with no error and nothing in the log to notice.
  //
  // That is how every list on the site went years without its fallback being
  // refreshed, while the counter cheerfully reported zero. Crawlers and
  // anyone with JavaScript off were reading whatever was last typed by hand.
  // Count the depth instead.
  html = rebuildLists(html, data, () => changes++);

  // Always written, even when nothing changed, so every page carries the
  // build stamp. That is what makes "did the build actually run?" answerable.
  writeFileSync(page, stamp(html));
  refreshed++;
  console.log(`  ${page} — ${changes} fallback block${changes === 1 ? "" : "s"} refreshed from the CMS`);
}
console.log(`${refreshed} pages refreshed`);

// ===========================================================================
// Third job: the long-form documents (About, Terms, Privacy).
//
// These are written as markdown in the CMS and rendered in the browser. The
// HTML carried a copy so the page never renders blank - and that copy went
// stale as soon as the markdown was edited, leaving crawlers reading an old
// version of the About page.
//
// Rendering the markdown here, with the same library the browser uses, ties
// the two together: edit in the CMS, push, and the HTML a crawler reads is
// rebuilt from the same source.
// ===========================================================================
const DOCS = ["about", "terms", "privacy"];

function innerRange(html, openTagStart) {
  // Walk forward from an opening <div ...> to its matching </div>.
  const from = html.indexOf(">", openTagStart) + 1;
  let depth = 1, i = from;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = from;
  let m;
  while ((m = re.exec(html))) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return [from, m.index];
  }
  return null;
}

let docsBuilt = 0;
for (const name of DOCS) {
  let html;
  try { html = readFileSync(`${name}.html`, "utf8"); } catch { continue; }
  let md = readFileSync(`content/pages/${name}.md`, "utf8");
  md = md.replace(/^\uFEFF?---\s*\n[\s\S]*?\n---\s*\n/, "");   // strip front matter

  const open = html.indexOf(`<div class="doc" data-doc="${name}"`);
  if (open === -1) continue;
  const range = innerRange(html, open);
  if (!range) continue;

  const rendered = marked.parse(md, { gfm: true });
  html = html.slice(0, range[0]) + "\n" + rendered + html.slice(range[1]);

  // Title and description from the document itself, so they track edits too.
  const h1 = md.match(/^#\s+(.+)$/m);
  if (h1) {
    html = html.replace(/<title>[^<]*<\/title>/, `<title>Social Capital \u2014 ${esc(h1[1].trim())}</title>`);
  }
  const firstPara = md.split(/\n\s*\n/).find(
    (b) => b.trim() && !b.startsWith("#") && !b.startsWith(">") && !b.startsWith("*") && !b.startsWith("-")
  );
  if (firstPara) {
    const desc = esc(firstPara.replace(/[*_`\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 300));
    html = /<meta name="description"/.test(html)
      ? html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${desc}">`)
      : html.replace("</head>", `<meta name="description" content="${desc}">\n</head>`);
  }

  writeFileSync(`${name}.html`, warn(stamp(html), `content/pages/${name}.md`));
  docsBuilt++;
  console.log(`  ${name}.html — rebuilt from content/pages/${name}.md`);
}
console.log(`${docsBuilt} documents rebuilt`);


// ===========================================================================
// The navigation and footer, from one copy each.
//
// They used to be pasted into all nineteen pages. Changing a nav item meant
// nineteen edits and hoping none were missed - survivable with a script,
// miserable for a person. partials/nav.html and partials/footer.html are now
// the only copies, and this replaces whatever is in each page with them.
//
// The element is found by counting tag depth rather than with a non-greedy
// regex, for the reason written out above rebuildLists.
// ===========================================================================
function replaceElement(html, tag, replacement) {
  // Ignore anything inside an HTML comment. A comment that happens to contain
  // the words <nav>...</nav> - the note at the top of partials/nav.html did
  // exactly that - otherwise gets matched instead of the real element, and the
  // page ends up with a nav spliced into the middle of a comment.
  const comments = [];
  for (const c of html.matchAll(/<!--[\s\S]*?-->/g)) {
    comments.push([c.index, c.index + c[0].length]);
  }
  const inComment = (i) => comments.some(([a, b]) => i >= a && i < b);

  const open = new RegExp(`<${tag}(\\s[^>]*)?>`, "gi");
  let m = null;
  for (const candidate of html.matchAll(open)) {
    if (!inComment(candidate.index)) { m = candidate; break; }
  }
  if (!m) return html;

  const bodyStart = m.index + m[0].length;
  const step = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "gi");
  step.lastIndex = bodyStart;
  let depth = 1, end = -1, t;
  while ((t = step.exec(html)) !== null) {
    if (t[0].startsWith("</")) { depth--; if (depth === 0) { end = step.lastIndex; break; } }
    else if (!t[0].endsWith("/>")) depth++;
  }
  if (end === -1) return html;
  return html.slice(0, m.index) + replacement + html.slice(end);
}

// Which nav link should be marked as the current page.
function pageSlug(file) {
  if (file.startsWith("routes/") || file.startsWith("funding/") ||
      file.startsWith("careers/") || file === "guide.html") return "guides";
  return file.replace(/\.html$/, "");
}

function markCurrent(nav, slug) {
  return nav.replace(
    new RegExp(`(<a [^>]*data-page="${slug}")`, "g"),
    '$1 class="current" aria-current="page"'
  ).replace(/class="current" aria-current="page"([^>]*class=")/g, '$1current ');
}

// The notes at the top of each partial are for whoever edits it, not for
// visitors. Strip comments before injecting, or fourteen lines of instructions
// ship with every page.
const partial = (f) =>
  readFileSync(f, "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();

const NAV = partial("partials/nav.html");
const FOOTER = partial("partials/footer.html");

const everyPage = [
  ...readdirSync(".").filter((f) => f.endsWith(".html")),
  ...SECTIONS.flatMap((s) =>
    existsSync(s) ? readdirSync(s).filter((f) => f.endsWith(".html")).map((f) => `${s}/${f}`) : []
  ),
];

let navved = 0;
for (const file of everyPage) {
  let html = readFileSync(file, "utf8");
  if (!/<nav[\s>]/i.test(html) && !/<footer[\s>]/i.test(html)) continue;

  const before = html;
  html = replaceElement(html, "nav", markCurrent(NAV, pageSlug(file)));
  html = replaceElement(html, "footer", FOOTER);
  if (html !== before) { writeFileSync(file, html); navved++; }
}
console.log(`\n${navved} pages given the shared nav and footer`);

// ===========================================================================
// The site design: fonts, colours, sizes and spacing chosen in the CMS.
// Written to css/design.css, which every page loads straight after site.css.
// ===========================================================================
const design = JSON.parse(readFileSync("content/design.json", "utf8"));
writeFileSync("css/design.css", designCss(design));
for (const file of everyPage) {
  const before = readFileSync(file, "utf8");
  if (!before.includes("/css/site.css")) continue;
  const theme = designTheme(design);
  let html = before
    .replace(/<html lang="en"[^>]*>/, `<html lang="en"${theme ? ` data-theme="${theme}"` : ""}>`);
  if (!html.includes("/css/design.css")) {
    html = html.replace(/(<link rel="stylesheet" href="\/css\/site\.css[^>]*>)/,
      `$1\n<link rel="stylesheet" href="/css/design.css">`);
  }
  if (html !== before) writeFileSync(file, html);
}
console.log("site design written to css/design.css");

// ===========================================================================
// Fourth job: put a fingerprint on the stylesheet and the scripts.
//
// Cloudflare serves the HTML fresh on every request but caches css and js in
// the visitor's browser for four hours, and it ignores any Cache-Control we
// try to set in _headers. The result is the worst of both: somebody who
// visited this morning gets this afternoon's pages wrapped in this morning's
// stylesheet. That is how the phone menu first went live as an unstyled nav
// with a bare button in the corner.
//
// So every asset reference gets ?v=<first 8 characters of a hash of the
// file's own contents>. Change the file, the URL changes, and every browser
// fetches it because as far as it is concerned this is a file it has never
// seen. Leave the file alone and the fingerprint is identical, so the
// four-hour cache still does its job.
//
// Nothing to maintain: this runs on every deploy and works out the hashes
// itself. If you add a new .js file, reference it normally without a ?v= and
// this will stamp it.
// ===========================================================================
import { createHash } from "node:crypto";

const fingerprints = new Map();
function fingerprint(assetPath) {
  if (!fingerprints.has(assetPath)) {
    let v = "";
    try {
      v = createHash("sha1").update(readFileSync(assetPath)).digest("hex").slice(0, 8);
    } catch {
      // Referenced but missing. Leave the URL untouched rather than invent a
      // version for a file that is not there - a 404 is easier to diagnose.
    }
    fingerprints.set(assetPath, v);
  }
  return fingerprints.get(assetPath);
}

function versionAssets(html) {
  // Matches href="/css/site.css", src="js/nav.js", src="../js/x.js" and the
  // same with a ?v= already on the end. Deliberately anchored to the two
  // folders we own, so the Supabase CDN script is never touched.
  return html.replace(
    /(href|src)="((?:\.\.\/|\/)?(?:css|js)\/[A-Za-z0-9._-]+\.(?:css|js))(?:\?v=[a-f0-9]*)?"/g,
    (whole, attr, url) => {
      const onDisk = url.replace(/^(?:\.\.\/|\/)/, "");
      const v = fingerprint(onDisk);
      return v ? `${attr}="${url}?v=${v}"` : `${attr}="${url}"`;
    }
  );
}

// Every page on the site, not just the ones the jobs above touch.
const htmlFiles = [
  ...readdirSync(".").filter((f) => f.endsWith(".html")),
  ...SECTIONS.flatMap((s) =>
    existsSync(s) ? readdirSync(s).filter((f) => f.endsWith(".html")).map((f) => `${s}/${f}`) : []
  ),
];

let versioned = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  const next = versionAssets(html);
  if (next !== html) {
    writeFileSync(file, next);
    versioned++;
  }
}
console.log(`\n${versioned} pages fingerprinted (${[...fingerprints.keys()].length} assets)`);
