/* Reviewed mount point: not a page replacement, proxy, crawler, or arbitrary URL loader. */
(function () {
  'use strict';
  if (!/^\/original(?:\/|\/index\.html)?$/.test(window.location.pathname)) return;
  if (window.ZebraEvidenceOverlay) window.ZebraEvidenceOverlay.mount(window);
})();
