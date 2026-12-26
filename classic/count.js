// Counts this page in the demo's views: the same counter and rules as the guided demo (app.js).
// One view per browser tab session across all demo pages. A visit with ?v= or ?me=1 marks the
// owner's browser, which is never counted. The guided demo shows the number; other pages only count.
(function () {
  function store(kind, key, val) {
    try { var s = window[kind]; if (val === undefined) return s.getItem(key); s.setItem(key, val); } catch (e) { return null; }
  }
  var qs = new URLSearchParams(location.search);
  if (qs.has('me') || qs.has('v')) store('localStorage', 'qa-demo-owner', '1');
  if (store('localStorage', 'qa-demo-owner') === '1' || store('sessionStorage', 'qa-demo-viewed') === '1') return;
  fetch('https://abacus.jasoncameron.dev/hit/qa-genai-agent-demo/home-views', { cache: 'no-store' })
    .then(function (r) { if (r.ok) store('sessionStorage', 'qa-demo-viewed', '1'); })
    .catch(function () {});
})();
