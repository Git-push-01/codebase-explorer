// ====================================================================
// DevTools entry — creates the "Codebase Explorer" panel in DevTools
// ====================================================================

chrome.devtools.panels.create(
  'Codebase Explorer',
  'icons/icon16.png',
  'panel.html',
  (panel) => {
    console.log('[CE] DevTools panel created');
  }
);
