// ====================================================================
// Codebase Explorer — Popup Script
// Configures the backend URL and shows connection status.
// ====================================================================

const serverInput = document.getElementById('server-url');
const saveBtn = document.getElementById('save-btn');
const toggleBtn = document.getElementById('toggle-btn');
const panelBtn = document.getElementById('panel-btn');
const inspectBtn = document.getElementById('inspect-btn');
const repoOwnerInput = document.getElementById('repo-owner');
const repoNameInput = document.getElementById('repo-name');
const repoSaveBtn = document.getElementById('repo-save');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const statsSection = document.getElementById('stats-section');
const statComponents = document.getElementById('stat-components');
const statTeams = document.getElementById('stat-teams');
const toastEl = document.getElementById('toast');

const DEFAULT_URL = 'http://localhost:3001';

// ── Helpers ──────────────────────────────────────────────────────────

function showToast(msg, type) {
  toastEl.textContent = msg;
  toastEl.className = `toast ${type}`;
  setTimeout(() => { toastEl.className = 'toast'; }, 3000);
}

async function checkConnection(url) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/components`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { ok: false, components: 0, teams: 0 };
    const json = await res.json();
    const components = json.data || [];

    // Also fetch teams
    let teams = [];
    try {
      const tr = await fetch(`${url.replace(/\/$/, '')}/api/components/teams`, { signal: AbortSignal.timeout(3000) });
      const tj = await tr.json();
      teams = tj.data || [];
    } catch { /* ignore */ }

    return { ok: true, components: components.length, teams: teams.length };
  } catch {
    return { ok: false, components: 0, teams: 0 };
  }
}

function updateStatus(result) {
  if (result.ok) {
    statusDot.className = 'dot ok';
    statusText.textContent = `Connected — ${result.components} components`;
    statsSection.style.display = '';
    statComponents.textContent = result.components;
    statTeams.textContent = result.teams;
  } else {
    statusDot.className = 'dot err';
    statusText.textContent = 'Cannot reach backend server';
    statsSection.style.display = 'none';
  }
}

// ── Init ─────────────────────────────────────────────────────────────

chrome.storage.local.get(['serverUrl'], async (data) => {
  const url = data.serverUrl || DEFAULT_URL;
  serverInput.value = url;
  const result = await checkConnection(url);
  updateStatus(result);
});

// ── Save ─────────────────────────────────────────────────────────────

saveBtn.addEventListener('click', async () => {
  const url = serverInput.value.trim() || DEFAULT_URL;
  statusDot.className = 'dot loading';
  statusText.textContent = 'Connecting…';

  const result = await checkConnection(url);
  updateStatus(result);

  if (result.ok) {
    chrome.storage.local.set({ serverUrl: url });
    showToast('Connected & saved!', 'success');

    // Notify all content scripts to update
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, { type: 'UPDATE_CONFIG', serverUrl: url }).catch(() => {});
      });
    });
  } else {
    showToast('Could not reach server — check the URL', 'error');
  }
});

// ── Toggle overlay on current tab ────────────────────────────────────

toggleBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_OVERLAY' }).catch(() => {
      showToast('Overlay not available on this page', 'error');
    });
    window.close(); // close popup so overlay is visible
  }
});

// ── Open full visualizer in side panel ───────────────────────────────

panelBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => {
      showToast('Side panel not available', 'error');
    });
  }
});

// ── Inspect Mode ─────────────────────────────────────────────────────

inspectBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_INSPECT' }).catch(() => {
      showToast('Inspect mode not available on this page', 'error');
    });
    window.close();
  }
});

// ── Repo Config for Inspect ──────────────────────────────────────────

chrome.storage.local.get(['inspectOwner', 'inspectRepo'], (data) => {
  if (data.inspectOwner) repoOwnerInput.value = data.inspectOwner;
  if (data.inspectRepo) repoNameInput.value = data.inspectRepo;
});

repoSaveBtn.addEventListener('click', () => {
  const owner = repoOwnerInput.value.trim();
  const repo = repoNameInput.value.trim();
  if (!owner || !repo) {
    showToast('Please enter both owner and repo name', 'error');
    return;
  }
  chrome.storage.local.set({ inspectOwner: owner, inspectRepo: repo }, () => {
    showToast(`Repo set to ${owner}/${repo}`, 'success');
    // Notify content scripts so they pick up the new repo config
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, {
          type: 'UPDATE_INSPECT_REPO',
          owner,
          repo,
        }).catch(() => {});
      });
    });
  });
});
