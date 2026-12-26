# QA GenAI Agent — QA demo

![Guided demo: the Jira panel step, results per environment inside the ticket](assets/demo.gif)

One page (`index.html`): **GO** runs a 24-step autopilot, **scroll** opens the product tour. Both read `data/demo.json`; the code is `app.js` and `styles.css`.

`autopilot.html` redirects to `/#go`.

`live/` is a separate 3D version (WebGL, Three.js from jsDelivr): a scroll-driven flight through the same story. It is linked from the landing screen.

`case-study/` is a one-page write-up of the same sample run, for readers who prefer text.

**Views:** the guided demo, `live/` and `case-study/` all count into one view counter (`count.js` on the other two pages), once per browser tab session. A visit with `?v=` or `?me=1` marks the owner's browser, which is never counted. The number is shown on the guided demo.

Fictional Northwind Story, sample data only · https://frkshkh.github.io/qa-genai-agent-demo/?v=57

**Fresh pages:** `version.json` holds the build number. Each page carries its own number and checks `version.json` on load; if a newer build is published it reloads once at that build (`?b=`), so visitors never stay on an old copy. After any change, run:

```bash
python3 tools/bump-version.py
```

It raises the number and updates every `?v=` in the pages and this README.

Run locally (opening the file directly will not load the data):

```bash
python3 -m http.server 8000
```

Author: Farukh Shiekh

**Smoke tests:** `npm install`, then `npm test`. Playwright checks every page on a desktop and a phone (build number, console errors, sideways scroll, deep links, the 3D page's one-scene-per-gesture). They also run on GitHub Actions on every push to `main`.

**Analytics (optional):** `analytics.js` adds GoatCounter page stats (free, open source, no cookies). It stays off until a site code is set in that file.

