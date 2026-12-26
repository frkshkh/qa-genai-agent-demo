// GoatCounter page analytics (free, open source, no cookies). Off until a site code is set below.
// To turn on: create a free account at goatcounter.com, then put its code here, e.g. 'qa-genai-demo'.
// The owner's browser (opened once with ?v= or ?me=1) is never counted, the same rule as the view counter.
(function () {
  var CODE = '';
  if (!CODE) return;
  try { if (localStorage.getItem('qa-demo-owner') === '1') return; } catch (e) {}
  var qs = new URLSearchParams(location.search);
  if (qs.has('me') || qs.has('v')) return;
  window.goatcounter = { no_onload: true };
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://' + CODE + '.goatcounter.com/count');
  s.onload = function () {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: location.pathname });
  };
  document.head.appendChild(s);
})();
