// ====================================================================
// Codebase Explorer — Background Service Worker
// Handles:
//   1. Extension icon click → opens popup for config
//   2. Keyboard shortcut (Cmd+Shift+K) → toggle overlay
//   3. Side panel management for full visualizer
//   4. Context menu "Look up component"
// ====================================================================

// ── Install / update ─────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener((details) => {
  // Set default config
  chrome.storage.local.get(['serverUrl'], (data) => {
    if (!data.serverUrl) {
      chrome.storage.local.set({ serverUrl: 'http://localhost:3001' });
    }
  });

  // Create context menu item
  chrome.contextMenus.create({
    id: 'ce-lookup',
    title: 'Look up "%s" in Codebase Explorer',
    contexts: ['selection'],
  });

  if (details.reason === 'install') {
    console.log('[CE] Codebase Explorer installed — configure via the popup');
  }
});

// ── Keyboard shortcut (defined in manifest commands) ─────────────────

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-overlay') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_OVERLAY' }).catch(() => {
        // Content script not injected yet — programmatically inject it
        injectContentScript(tab.id);
      });
    }
  }

  if (command === 'toggle-inspect') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_INSPECT' }).catch(() => {
        injectContentScript(tab.id).then(() => {
          setTimeout(() => {
            chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_INSPECT' }).catch(() => {});
          }, 500);
        });
      });
    }
  }
});

// ── Context menu handler ─────────────────────────────────────────────

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'ce-lookup' && tab?.id) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_OVERLAY' });
    } catch {
      await injectContentScript(tab.id);
      setTimeout(() => {
        chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_OVERLAY' }).catch(() => {});
      }, 500);
    }
  }
});

// ── Messages from content script / popup ─────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === 'OPEN_SIDE_PANEL') {
    const tabId = sender.tab?.id;
    if (tabId) {
      chrome.sidePanel.open({ tabId }).catch(() => {});
    }
  }
});

// ── Side panel behavior ──────────────────────────────────────────────

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});

// ── Helper: inject content script programmatically ───────────────────

async function injectContentScript(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ['content.css'],
    });
  } catch (e) {
    console.warn('[CE] Cannot inject into this page:', e.message);
  }
}

console.log('[CE] Codebase Explorer background service worker loaded');
