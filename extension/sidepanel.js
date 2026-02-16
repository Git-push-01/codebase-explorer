// Side panel script — loads the Vite dev server in an iframe

const DEFAULT_URL = 'http://localhost:5173';

const statusEl = document.getElementById('status');
const frameEl = document.getElementById('app-frame');
const setupEl = document.getElementById('setup');
const urlInput = document.getElementById('server-url');
const connectBtn = document.getElementById('connect-btn');

async function checkServer(url) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    // Try loading the frontend directly (backend may be on different port)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch {
      return false;
    }
  }
}

async function connect(url) {
  statusEl.textContent = 'Connecting…';
  statusEl.className = 'status';

  const ok = await checkServer(url);
  if (ok) {
    statusEl.textContent = 'Connected';
    statusEl.className = 'status connected';
    frameEl.src = url;
    frameEl.style.display = 'block';
    setupEl.style.display = 'none';

    // Save URL for next time
    chrome.storage.local.set({ serverUrl: url });
  } else {
    statusEl.textContent = 'Could not connect — is the dev server running?';
    statusEl.className = 'status error';
    setupEl.style.display = 'block';
    urlInput.value = url;
  }
}

// Try saved URL or default
chrome.storage.local.get(['serverUrl'], (result) => {
  const url = result.serverUrl || DEFAULT_URL;
  connect(url);
});

connectBtn.addEventListener('click', () => {
  const url = urlInput.value.trim() || DEFAULT_URL;
  connect(url);
});

urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') connectBtn.click();
});
