# QA GenAI Agent — QA demo

![Guided demo: the Jira panel step, results per environment inside the ticket](assets/demo.gif)

Fictional Northwind Story, sample data only · https://frkshkh.github.io/qa-genai-agent-demo/?v=60

All pages read `data/demo.json`. Shared code and styles are in `assets/` (`site.*` for the header and design system, `guided.*`, `product.*`, `live.*`, `case.*`).

| Page | Path | What it is |
| --- | --- | --- |
| Guided Demo | `/` | The Cortex hero: one ticket moves through the six agents and you, with a caption from the data. **GO** runs the 24-step autopilot in five phases (Understand, Generate, Run, Decide, Scale). Each step has its own visual and a deep link (`#step=<id>`). Step cards are at most 560 px tall and fit with the controls on a short screen; they scroll inside, a light arrow shows when there is more, and the autopilot scrolls them at reading pace. Scrolling, keys or touch hold it until 1.5 s after you stop; pressing Autopilot on a step you are on carries on from where you are. Below it, the product tour shows the 12 product screens, including the Claude connector chat (generate, run, share the report, then draft the bug with its evidence). One header at a time: a slim bar replaces the full header once it scrolls away. |
| 3D Flight | `/live/` | A particle brain (Three.js from jsDelivr) with the six agents and you. One wheel push, swipe or key moves one chapter; Play paces each chapter by its reading time. Add `?flat` for the flat fallback. |
| Case Study | `/case-study/` | A one-page write-up of the same sample run. |
| Classic demo | `/classic/` | The previous demo (build 57: `app.js`, `styles.css`, `live/`, `case-study/` and its own copy of the data), kept online as a backup. It is frozen: change the pages above, not this. |

`autopilot.html` redirects to `/#go`, which starts the autopilot.

**Views:** every page counts into one view counter (`count.js`), once per browser tab session. A visit with `?v=` or `?me=1` marks the owner's browser, which is never counted. The classic guided demo shows the number.

**Fresh pages:** `version.json` holds the build number. Each page carries its own number and checks `version.json` on load; if a newer build is published it reloads once at that build (`?b=`), so visitors never stay on an old copy. After any change, run:

```bash
python3 tools/bump-version.py
```

It raises the number and updates every `?v=` in the pages (the classic pages included) and this README.

Run locally (opening the file directly will not load the data):

```bash
python3 -m http.server 8000
```

Author: Farukh Shiekh

**Smoke tests:** `npm install`, then `npm test`. Playwright checks every page, the classic ones included, on a desktop and a phone: build number, console errors, sideways scroll, GO, deep links and the 3D page's one-chapter-per-gesture. They also run on GitHub Actions on every push to `main`.

**Analytics (optional):** `analytics.js` adds GoatCounter page stats (free, open source, no cookies). It stays off until a site code is set in that file.
