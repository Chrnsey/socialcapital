# Editing the site yourself

Everything a visitor can read is now editable without code, at:

**https://socialcapital.ie/admin/**

Sign in with GitHub. Save, and the site updates itself in about 30 seconds.

---

## What's where

| In the CMS sidebar | What it controls |
|---|---|
| **Page wording → Homepage** | The front page, built from sections (see below) |
| **Site design** | Fonts, colours, text size, spacing and page width, for the whole site |
| **Page wording → For schools page** | Including the founding-schools offer and its number |
| **Page wording → Become a mentor page** | Including your founder statement |
| **Page wording → Left school? page** | The alumni signup page |
| **Page wording → For businesses page** | |
| **Documents → About page** | Edited like a Word document |
| **Documents → Terms of use** | ⚠️ Legal — see below |
| **Documents → Privacy notice** | ⚠️ Legal — see below |
| **Ways in / Paying for it / Careers** | The guide pages |
| **Industry descriptions** | Blurbs schools see in the directory |

---

## The homepage: sections you control

The homepage is a list of sections. Open **Page wording → Homepage** and the page shows beside the form as you type.

- **Move one:** drag it by the two short lines at its top edge
- **Hide one:** open it and switch on *Hide this section*. It stays in the CMS and comes off the site
- **Delete one:** the × in its corner
- **Add one:** *Add section*, then pick a kind: opening headline, text, cards, quote, picture, numbers, or buttons
- **Change how it looks:** open *Look* at the bottom of the section for text size, left or centre, plain or tinted, and how many columns

Every box is optional. Leave one empty and it leaves no gap.

The other pages still have fixed boxes.

## Site design

**Site design** changes the whole site at once: light or dark, two colours, the heading and text fonts, text size, heading size, spacing, page width and corners. The preview shows it on the homepage before you save.

Pick any colour you like. Where it would be too pale to read, buttons and links use a darker version of it. The logo is a picture, so it stays green.

---

## Two kinds of editor

**Most pages are a set of boxes.** Each heading and paragraph has its own box. Lists — like "What a school gets" — have **Add**, delete and drag-to-reorder buttons, so you can add a sixth point or remove one.

**About, Terms and Privacy are one big text area**, like a document. A toolbar gives you headings, bold, lists and links. A few things worth knowing:

- Start a line with `>` to make a **green highlighted box**
- `## Heading` makes a section heading
- `**word**` makes it bold
- `[words](https://link)` makes a link
- A blank line between paragraphs is what makes them separate

There's a toggle between **rich text** and **markdown** at the top of that box. Rich text is easier; markdown shows you exactly what's there.

---

## Terms and Privacy — take care

These aren't just wording. **They describe what you're legally committing to.**

- **Change the date at the top** whenever you change anything
- **Privacy must match what you actually do.** If you start collecting anything new about people, it has to be added. If you stop, take it out.
- **Get a solicitor to look at anything substantial** before relying on it
- Rewording for tone is fine. Changing what's promised is not a tone edit.

---

## Things that are safe to try

**You can't break the site by editing text.** Every page keeps a copy of its last wording built in, so if a save goes wrong the page shows the old version rather than going blank. And every change is kept in history — nothing is ever truly lost.

To see what changed and when: https://github.com/Chrnsey/socialcapital/commits/main
Your own edits show up there as "Update Page wording …".

---

## Things NOT to change

- Fields labelled **"Internal code"** or **"Web address"** in the guides and industries. They link things together, and changing them breaks those links.
- Anything with `<strong>` tags in it — you can change the words between them, but leave the tags.

---

## If something looks wrong after you save

1. Wait a minute — the site takes about 30 seconds to update
2. Hard-refresh the page: **⌘ + Shift + R**
3. Still wrong? The history link above shows exactly what changed, and anything can be put back.

---

## Finding the lines that still sound machine-written

There is a checker that reads every page and points at the lines with the usual AI tells: dashes doing a comma's job, stock phrases, lists of three, hedging, paragraphs that end on reassurance, long words, long sentences and a reading grade above 7 on student pages. It also catches DEIS on a page students can read.

It only reports. It never changes a word.

In Claude Code, ask for "the voice check", or run it yourself from the project folder:

    node check-voice.mjs              every page, worst first
    node check-voice.mjs routes       just one page
    node check-voice.mjs --summary    just the table
    node check-voice.mjs --all        include the lines you wrote yourself

Anything you typed yourself in the CMS is left out, because that is your voice, not AI. It works this out from the site's history, so it only knows about edits that have been saved. The one exception is the DEIS rule, which it checks everywhere.

Each flag gives the CMS box it is in (for example *Ways in › Apprenticeships › Main explanation*), so you can go straight to it in the CMS. A flag is a prompt to look, not a verdict. Ignore any you disagree with.

Edits you make in the CMS are saved to GitHub, not to this computer. Run `git pull` first so the checker reads your latest wording.
