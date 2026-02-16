// ====================================================================
// Codebase Explorer — Content Script
// Injects a command-palette overlay onto any page.
// Hotkey: Cmd+Shift+K (Mac) / Ctrl+Shift+K (Windows/Linux)
// ====================================================================

(function () {
  'use strict';
  if (document.getElementById('ce-root')) return; // already injected

  // ── Shadow DOM host ──────────────────────────────────────────────
  const HOST = document.createElement('div');
  HOST.id = 'ce-root';
  HOST.style.cssText = 'all:initial; position:fixed; z-index:2147483647; top:0; left:0; width:0; height:0;';
  document.documentElement.appendChild(HOST);

  const shadow = HOST.attachShadow({ mode: 'closed' });

  // Inject styles
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = chrome.runtime.getURL('content.css');
  shadow.appendChild(link);

  // ── State ────────────────────────────────────────────────────────
  let allComponents = [];
  let activeIndex = 0;
  let isOpen = false;
  let serverUrl = '';

  // ── Build DOM ────────────────────────────────────────────────────
  const overlay = document.createElement('div');
  overlay.id = 'ce-overlay';
  overlay.classList.add('ce-hidden');
  overlay.innerHTML = `
    <div class="ce-palette">
      <div class="ce-search-row">
        <svg class="ce-search-icon" viewBox="0 0 20 20" fill="currentColor">
          <path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.45 4.38l4.09 4.08a.75.75 0 11-1.06 1.06l-4.08-4.09A7 7 0 012 9z" clip-rule="evenodd"/>
        </svg>
        <input class="ce-search-input" type="text" placeholder="Search components… (type to filter)" autofocus />
        <span class="ce-kbd">ESC</span>
      </div>
      <div class="ce-results"></div>
      <div class="ce-status-bar">
        <span class="ce-server-status"></span>
        <span>⌘⇧K to toggle</span>
      </div>
    </div>
  `;
  shadow.appendChild(overlay);

  // Detail drawer
  const drawer = document.createElement('div');
  drawer.id = 'ce-detail-drawer';
  drawer.innerHTML = `
    <div class="ce-drawer-header">
      <span class="ce-drawer-title"></span>
      <button class="ce-drawer-close">✕</button>
    </div>
    <div class="ce-drawer-body"></div>
  `;
  shadow.appendChild(drawer);

  // ── Element refs ─────────────────────────────────────────────────
  const searchInput = shadow.querySelector('.ce-search-input');
  const resultsEl = shadow.querySelector('.ce-results');
  const statusEl = shadow.querySelector('.ce-server-status');
  const drawerTitle = shadow.querySelector('.ce-drawer-title');
  const drawerBody = shadow.querySelector('.ce-drawer-body');
  const drawerCloseBtn = shadow.querySelector('.ce-drawer-close');

  // ── API helpers ──────────────────────────────────────────────────
  function apiUrl(path) {
    const base = serverUrl.replace(/\/$/, '');
    return `${base}${path}`;
  }

  async function apiFetch(path) {
    try {
      const res = await fetch(apiUrl(path));
      if (!res.ok) throw new Error(`${res.status}`);
      const json = await res.json();
      return json.success ? json.data : null;
    } catch (e) {
      console.warn('[CE] API error:', path, e.message);
      return null;
    }
  }

  // ── Load all components ──────────────────────────────────────────
  async function loadComponents() {
    statusEl.innerHTML = '<span class="ce-spinner"></span>';
    const data = await apiFetch('/api/components');
    if (data) {
      allComponents = data;
      statusEl.innerHTML = `<span class="ce-connected">● Connected</span> — ${data.length} components`;
    } else {
      statusEl.innerHTML = `<span class="ce-disconnected">● Disconnected</span>`;
    }
  }

  // ── Render results ───────────────────────────────────────────────
  const TYPE_LABELS = { frontend: 'FE', backend: 'BE', api: 'API', library: 'LIB', service: 'SVC', database: 'DB', infra: 'INF' };

  function renderResults(query) {
    const q = (query || '').toLowerCase().trim();
    const filtered = q
      ? allComponents.filter(c =>
          c.name.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          (c.teamOwner || '').toLowerCase().includes(q) ||
          (c.techStack || []).some(t => t.toLowerCase().includes(q))
        )
      : allComponents;

    activeIndex = 0;

    if (filtered.length === 0) {
      resultsEl.innerHTML = `<div class="ce-empty">${q ? 'No components match "' + escHtml(q) + '"' : 'No components loaded'}</div>`;
      return;
    }

    resultsEl.innerHTML = filtered.map((c, i) => `
      <div class="ce-result-item ${i === 0 ? 'ce-active' : ''}" data-id="${c.id}">
        <div class="ce-result-icon ce-type-${c.type || 'service'}">${TYPE_LABELS[c.type] || '?'}</div>
        <div class="ce-result-info">
          <div class="ce-result-name">${escHtml(c.name)}</div>
          <div class="ce-result-meta">
            <span class="ce-status-dot ce-status-${c.status || 'healthy'}"></span>
            <span>${escHtml(c.status || 'healthy')}</span>
            ${c.techStack ? '· ' + c.techStack.slice(0, 3).map(t => escHtml(t)).join(', ') : ''}
          </div>
        </div>
        <span class="ce-result-team">${escHtml(c.teamOwner || '')}</span>
      </div>
    `).join('');

    // Click handlers
    resultsEl.querySelectorAll('.ce-result-item').forEach(el => {
      el.addEventListener('click', () => openDetail(el.dataset.id));
    });
  }

  // ── Detail drawer ────────────────────────────────────────────────
  async function openDetail(componentId) {
    closePalette();
    drawer.classList.add('ce-open');

    drawerTitle.textContent = 'Loading…';
    drawerBody.innerHTML = '<div style="text-align:center;padding:40px"><span class="ce-spinner"></span></div>';

    const details = await apiFetch(`/api/components/${componentId}`);
    if (!details) {
      drawerTitle.textContent = 'Error';
      drawerBody.innerHTML = '<div class="ce-empty">Could not load component details.</div>';
      return;
    }

    // Parse repo owner/repo for GitHub fetch
    let repoInfo = null;
    let commits = [];
    if (details.repoUrl) {
      const m = details.repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
      if (m) {
        const ghData = await apiFetch(`/api/github/repos/${m[1]}/${m[2]}`);
        if (ghData) {
          repoInfo = ghData.repo;
          commits = (ghData.commits || []).slice(0, 5);
        }
      }
    }

    drawerTitle.innerHTML = `
      <span class="ce-status-dot ce-status-${details.status || 'healthy'}"></span>
      ${escHtml(details.name)}
    `;

    drawerBody.innerHTML = buildDetailHTML(details, repoInfo, commits);

    // Wire "Ask a Question" button
    const askBtn = drawerBody.querySelector('.ce-ask-btn');
    if (askBtn) {
      askBtn.addEventListener('click', () => {
        // Send message to background to open the side panel for ticket creation
        chrome.runtime.sendMessage({
          type: 'OPEN_SIDE_PANEL',
          componentId: details.id,
        });
      });
    }
  }

  function buildDetailHTML(d, repo, commits) {
    let html = '';

    // Description
    if (d.description) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Description</div>
        <div class="ce-section-desc">${escHtml(d.description)}</div>
      </div>`;
    }

    // Overview
    html += `<div class="ce-section">
      <div class="ce-section-title">Overview</div>
      <div class="ce-kv-grid">
        <span class="ce-kv-label">Type</span>
        <span class="ce-kv-value">${escHtml(d.type || '—')}</span>
        <span class="ce-kv-label">Status</span>
        <span class="ce-kv-value">${escHtml(d.status || '—')}</span>
        <span class="ce-kv-label">Team</span>
        <span class="ce-kv-value">${escHtml(d.teamOwner || '—')}</span>
        <span class="ce-kv-label">Repo</span>
        <span class="ce-kv-value">${d.repoUrl ? `<a href="${escHtml(d.repoUrl)}" target="_blank">${escHtml(d.repoUrl.replace('https://github.com/', ''))}</a>` : '—'}</span>
        <span class="ce-kv-label">Path</span>
        <span class="ce-kv-value">${escHtml(d.filePath || '—')}</span>
        <span class="ce-kv-label">Updated</span>
        <span class="ce-kv-value">${d.lastUpdated ? new Date(d.lastUpdated).toLocaleDateString() : '—'}</span>
      </div>
    </div>`;

    // Tech stack
    if (d.techStack && d.techStack.length) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Tech Stack</div>
        <div class="ce-badges">${d.techStack.map(t => `<span class="ce-badge">${escHtml(t)}</span>`).join('')}</div>
      </div>`;
    }

    // Team info
    if (d.teamInfo) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Team Info</div>
        <div class="ce-kv-grid">
          <span class="ce-kv-label">Lead</span>
          <span class="ce-kv-value">${escHtml(d.teamInfo.lead || '—')}</span>
          <span class="ce-kv-label">Slack</span>
          <span class="ce-kv-value">${escHtml(d.teamInfo.slackChannel || '—')}</span>
          <span class="ce-kv-label">Members</span>
          <span class="ce-kv-value">${(d.teamInfo.members || []).map(m => escHtml(m)).join(', ') || '—'}</span>
        </div>
      </div>`;
    }

    // GitHub stats
    if (repo) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Repository Info</div>
        <div class="ce-stats-grid">
          <div class="ce-stat-card"><div class="ce-stat-value">${repo.stars ?? '—'}</div><div class="ce-stat-label">Stars</div></div>
          <div class="ce-stat-card"><div class="ce-stat-value">${repo.forks ?? '—'}</div><div class="ce-stat-label">Forks</div></div>
          <div class="ce-stat-card"><div class="ce-stat-value">${repo.openIssues ?? '—'}</div><div class="ce-stat-label">Issues</div></div>
        </div>
      </div>`;
    }

    // Commits
    if (commits.length) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Recent Commits</div>
        <ul class="ce-list">${commits.map(c => `
          <li>
            <a class="ce-ticket-key" href="${escHtml(c.url)}" target="_blank">${escHtml(c.sha)}</a>
            <span>${escHtml(c.message.substring(0, 60))}</span>
          </li>
        `).join('')}</ul>
      </div>`;
    }

    // Dependencies
    if (d.dependencies && d.dependencies.length) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Dependencies (${d.dependencies.length})</div>
        <ul class="ce-list">${d.dependencies.map(dep => `<li>📦 ${escHtml(dep)}</li>`).join('')}</ul>
      </div>`;
    }

    // Jira tickets
    if (d.jiraTickets && d.jiraTickets.length) {
      html += `<div class="ce-section">
        <div class="ce-section-title">Jira Tickets (${d.jiraTickets.length})</div>
        <ul class="ce-list">${d.jiraTickets.map(t => `
          <li>
            <a class="ce-ticket-key" href="${escHtml(t.url)}" target="_blank">${escHtml(t.key)}</a>
            <span>${escHtml(t.summary)}</span>
            <span class="ce-ticket-status">${escHtml(t.status)}</span>
          </li>
        `).join('')}</ul>
      </div>`;
    }

    // Ask a Question button
    html += `<div class="ce-section" style="text-align:center;padding-top:8px">
      <button class="ce-ask-btn" style="
        padding: 10px 24px;
        background: #3b82f6;
        color: white;
        border: none;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        width: 100%;
      ">📋 Create Jira Ticket</button>
    </div>`;

    return html;
  }

  // ── Palette open / close ─────────────────────────────────────────
  function openPalette() {
    isOpen = true;
    overlay.classList.remove('ce-hidden');
    searchInput.value = '';
    renderResults('');
    // Focus after a tick so the animation starts
    requestAnimationFrame(() => searchInput.focus());
  }

  function closePalette() {
    isOpen = false;
    overlay.classList.add('ce-hidden');
  }

  function closeDrawer() {
    drawer.classList.remove('ce-open');
  }

  function toggle() {
    if (drawer.classList.contains('ce-open')) {
      closeDrawer();
      return;
    }
    if (isOpen) closePalette();
    else openPalette();
  }

  // ── Keyboard navigation ──────────────────────────────────────────
  function setActive(index) {
    const items = resultsEl.querySelectorAll('.ce-result-item');
    if (!items.length) return;
    items.forEach(el => el.classList.remove('ce-active'));
    activeIndex = Math.max(0, Math.min(index, items.length - 1));
    items[activeIndex].classList.add('ce-active');
    items[activeIndex].scrollIntoView({ block: 'nearest' });
  }

  searchInput.addEventListener('input', () => renderResults(searchInput.value));

  searchInput.addEventListener('keydown', (e) => {
    const items = resultsEl.querySelectorAll('.ce-result-item');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(activeIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(activeIndex - 1);
    } else if (e.key === 'Enter' && items.length) {
      e.preventDefault();
      const item = items[activeIndex];
      if (item) openDetail(item.dataset.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  });

  // Click backdrop to close
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closePalette();
  });

  // Drawer close
  drawerCloseBtn.addEventListener('click', closeDrawer);

  // ── Global hotkey: Cmd+Shift+K / Ctrl+Shift+K ───────────────────
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    }
    // Also close drawer on Escape
    if (e.key === 'Escape' && drawer.classList.contains('ce-open')) {
      closeDrawer();
    }
  });

  // ── Listen for messages from background / popup ──────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'TOGGLE_OVERLAY') toggle();
    if (msg.type === 'UPDATE_CONFIG') {
      serverUrl = msg.serverUrl || serverUrl;
      loadComponents();
    }
  });

  // ── Init ─────────────────────────────────────────────────────────
  chrome.storage.local.get(['serverUrl'], (result) => {
    serverUrl = result.serverUrl || 'http://localhost:3001';
    loadComponents();
  });

  // ── Utilities ────────────────────────────────────────────────────
  function escHtml(str) {
    const d = document.createElement('div');
    d.textContent = str || '';
    return d.innerHTML;
  }
})();
