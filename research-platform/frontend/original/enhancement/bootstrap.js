/* Reviewed mount point: not a page replacement, proxy, crawler, or arbitrary URL loader. */
(function () {
  'use strict';
  if (!['/original', '/original/', '/original/index.html', '/original/oeminfo/consume/index.html', '/original/forum/index.html'].includes(window.location.pathname)) return;
  if (window.ZebraEvidenceOverlay) window.ZebraEvidenceOverlay.mount(window);
})();
