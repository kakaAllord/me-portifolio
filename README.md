# Allord Archard

Full-stack developer. I build web products end to end: the interface, the API behind it
and the infrastructure it runs on. TypeScript and Python day to day, plus AI features and
the occasional hardware-connected project.

Available for freelance work.

- **WhatsApp**: [+255 795 977 630](https://wa.me/255795977630)
- **Email**: allordarchard99@gmail.com
- **GitHub**: [@kakaAllord](https://github.com/kakaAllord)

---

This is the source for my portfolio site. Plain HTML, CSS and JavaScript. No framework,
no build step, no dependencies. Open `index.html` and it runs.

Live at https://kakaallord.github.io/me-portifolio/, with a page per project under
`projects/<name>/`.

## Editing

- Contact details: `assets/js/config.js`.
- The projects: `tools/projects.mjs`. Home page copy (hero, services, process, about):
  `tools/build-projects.mjs`. After either, run `node tools/build-projects.mjs`. It rewrites
  `index.html`, every `projects/<name>/index.html` and `sitemap.xml`. Commit the generated
  files; GitHub Pages serves them as they are.
- Screenshots live in `assets/img/projects/<name>/` as WebP.
- Installers: after a new build lands in an app's `bin/`, run
  `node tools/publish-downloads.mjs <app>`, then rebuild, commit and push. It uploads the
  newest build of each kind to a GitHub release here and records it in
  `tools/downloads.json`; the binaries are never committed. Everything it uploads is public.
  It refuses an `.apk` signed with the debug key. `--only=android` leaves an app's other
  installers as they are. Shoprex needs `--bin=<folder>` with its arm64 `.apk` named
  `shoprex-<version>.apk`.

## Layout

| Path | What it is |
|---|---|
| `assets/css/site.css` | Tokens, home page and project pages |
| `assets/css/visuals.css` | The animated scenes used where a project has no screenshot |
| `assets/css/mobile.css` | The phone design (720px and below): tab bar, swipe reels, work tiles, timeline |
| `assets/js/site.js` | Nav, reveals, filters, counters, process line, project story, contact links |
| `assets/js/visuals.js` | What moves inside those scenes |
| `tools/` | Project data and the site generator |

Built desktop first, with a separate phone design in `mobile.css` that only loads at 720px
and below, so changes there never touch the laptop view. Every effect respects
`prefers-reduced-motion`.
