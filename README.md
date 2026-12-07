# QA GenAI Agent — QA demo

One page (`index.html`): **GO** runs a 22-step autopilot, **scroll** opens the product tour. Both read `data/demo.json`; the code is `app.js` and `styles.css`.

`autopilot.html` redirects to `/#go`.

`live/` is a separate 3D version (WebGL, Three.js from jsDelivr): a scroll-driven flight through the same story. It is linked from the landing screen.

Fictional Northwind Story, sample data only · https://frkshkh.github.io/qa-genai-agent-demo/?v=48

Run locally (opening the file directly will not load the data):

```bash
python3 -m http.server 8000
```

Author: Farukh Shiekh
