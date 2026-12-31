// ===========================================================================
// The live preview in the CMS, for the homepage and the Site design page.
//
// Draws with js/sections.js and js/design.js, the same two files the build
// uses, so what Jack sees while typing is what the site will show.
// ===========================================================================
import { renderSections } from "/js/sections.js";
import { designCss, designTheme } from "/js/design.js";

const { CMS, createClass, h } = window;

const tools = (getAsset) => ({
  md: (t) => window.marked.parse(String(t), { gfm: true }),
  icon: (name) => (window.SCIcons.has(name) ? window.SCIcons.svg(name) : ""),
  asset: (path) => String((getAsset && getAsset(path)) || path),
});

const plain = (value) => (value && value.toJS ? value.toJS() : value);

CMS.registerPreviewStyle("/fonts/fonts.css");
CMS.registerPreviewStyle("/css/site.css");
CMS.registerPreviewStyle("/css/design.css");

CMS.registerPreviewTemplate("index", createClass({
  render() {
    const sections = plain(this.props.entry.getIn(["data", "sections"])) || [];
    return h("div", { dangerouslySetInnerHTML: { __html: renderSections(sections, tools(this.props.getAsset)) } });
  },
}));

// The design page has no words of its own, so it is shown on the homepage.
CMS.registerPreviewTemplate("design", createClass({
  getInitialState() { return { sections: [] }; },
  componentDidMount() {
    fetch("/content/index.json", { cache: "no-cache" })
      .then((r) => r.json())
      .then((d) => this.setState({ sections: d.sections || [] }))
      .catch(() => {});
    this.applyTheme();
  },
  componentDidUpdate() { this.applyTheme(); },
  applyTheme() {
    if (!this.root) return;
    const page = this.root.ownerDocument.documentElement;
    const theme = designTheme(plain(this.props.entry.get("data")) || {});
    if (theme) page.setAttribute("data-theme", theme);
    else page.removeAttribute("data-theme");
  },
  render() {
    const design = plain(this.props.entry.get("data")) || {};
    return h("div", { ref: (el) => { this.root = el; } },
      h("style", { dangerouslySetInnerHTML: { __html: designCss(design) } }),
      h("div", { dangerouslySetInnerHTML: { __html: renderSections(this.state.sections, tools()) } }));
  },
}));
