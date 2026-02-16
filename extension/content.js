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
    if (msg.type === 'TOGGLE_INSPECT') toggleInspectMode();
    if (msg.type === 'UPDATE_CONFIG') {
      serverUrl = msg.serverUrl || serverUrl;
      loadComponents();
    }
  });

  // ── Init ─────────────────────────────────────────────────────────
  chrome.storage.local.get(['serverUrl', 'inspectOwner', 'inspectRepo'], (result) => {
    serverUrl = result.serverUrl || 'http://localhost:3001';
    inspectOwner = result.inspectOwner || '';
    inspectRepo = result.inspectRepo || '';
    loadComponents();
  });

  // ── Utilities ────────────────────────────────────────────────────
  function escHtml(str) {
    const d = document.createElement('div');
    d.textContent = str || '';
    return d.innerHTML;
  }

  // ====================================================================
  // INSPECT MODE — hover over any element to see its source code
  // Toggle: Cmd+Shift+I / Ctrl+Shift+I  (or from popup/background)
  // ====================================================================

  let inspectActive = false;
  let inspectOwner = '';
  let inspectRepo = '';
  let lastInspectedEl = null;
  let inspectCache = new Map();

  // Build inspect UI elements
  const inspectHighlight = document.createElement('div');
  inspectHighlight.id = 'ce-inspect-highlight';
  inspectHighlight.style.cssText = `
    position: fixed; pointer-events: none; z-index: 2147483646;
    border: 2px solid #58a6ff; background: rgba(88,166,255,0.08);
    border-radius: 4px; transition: all 0.1s ease-out; display: none;
  `;
  shadow.appendChild(inspectHighlight);

  const inspectTooltip = document.createElement('div');
  inspectTooltip.id = 'ce-inspect-tooltip';
  shadow.appendChild(inspectTooltip);

  // Add inspect-specific styles
  const inspectStyles = document.createElement('style');
  inspectStyles.textContent = `
    #ce-inspect-tooltip {
      position: fixed;
      z-index: 2147483647;
      max-width: 480px;
      min-width: 280px;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 8px;
      box-shadow: 0 12px 40px rgba(0,0,0,0.5);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #e6edf3;
      font-size: 12px;
      display: none;
      overflow: hidden;
    }
    #ce-inspect-tooltip.ce-visible { display: block; }
    .ce-it-header {
      padding: 8px 12px;
      background: #1c2128;
      border-bottom: 1px solid #30363d;
      display: flex; align-items: center; gap: 8px;
    }
    .ce-it-tag {
      font-family: 'SF Mono', Consolas, monospace;
      color: #ff7b72;
      font-size: 12px;
    }
    .ce-it-comp {
      color: #7ee787;
      font-weight: 700;
      font-size: 13px;
    }
    .ce-it-badge {
      font-size: 9px;
      padding: 2px 5px;
      background: #1a4321;
      color: #7ee787;
      border-radius: 3px;
      text-transform: uppercase;
      font-weight: 700;
    }
    .ce-it-branch {
      font-size: 10px;
      padding: 2px 6px;
      background: #1a2332;
      color: #58a6ff;
      border-radius: 3px;
      font-weight: 600;
      margin-left: auto;
    }
    .ce-it-body { padding: 8px 12px; max-height: 300px; overflow-y: auto; }
    .ce-it-file {
      display: flex; align-items: center; gap: 6px;
      margin-bottom: 6px;
    }
    .ce-it-filepath {
      color: #58a6ff; font-family: 'SF Mono', monospace;
      font-size: 11px; text-decoration: none;
    }
    .ce-it-filepath:hover { text-decoration: underline; }
    .ce-it-code {
      font-family: 'SF Mono', Consolas, monospace;
      font-size: 11px; line-height: 1.4;
      background: #0d1117; border: 1px solid #21262d;
      border-radius: 4px; padding: 6px 0;
      overflow-x: auto; max-height: 200px; overflow-y: auto;
    }
    .ce-it-line {
      display: flex; padding: 0 8px; min-height: 16px;
    }
    .ce-it-line.ce-hl { background: rgba(126,231,135,0.1); }
    .ce-it-ln {
      width: 35px; text-align: right; padding-right: 8px;
      color: #484f58; user-select: none; flex-shrink: 0;
      border-right: 1px solid #21262d; margin-right: 8px;
    }
    .ce-it-lc { white-space: pre; color: #e6edf3; }
    .ce-it-loading {
      text-align: center; padding: 12px; color: #848d97;
    }
    .ce-it-footer {
      padding: 6px 12px;
      border-top: 1px solid #30363d;
      font-size: 10px;
      color: #484f58;
      text-align: center;
    }
    .ce-it-repo {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 12px;
      background: #161b22;
      border-bottom: 1px solid #21262d;
      font-size: 11px;
    }
    .ce-it-repo-link {
      color: #58a6ff; text-decoration: none; font-weight: 600;
    }
    .ce-it-repo-link:hover { text-decoration: underline; }
    .ce-it-repo-lang {
      background: #1a2332; color: #79c0ff;
      padding: 1px 5px; border-radius: 3px;
      font-size: 9px; font-weight: 600;
    }
    .ce-it-repo-owner { color: #8b949e; }
    .ce-it-blame {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 3px 12px;
      font-size: 10px;
      color: #8b949e;
    }
    .ce-it-blame strong { color: #c9d1d9; }
    .ce-it-blame-msg {
      color: #6e7681;
      font-style: italic;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 240px;
    }
    .ce-it-team {
      padding: 3px 12px;
      font-size: 10px;
      color: #79c0ff;
      font-weight: 600;
    }
    .ce-inspect-banner {
      position: fixed; top: 0; left: 50%; transform: translateX(-50%);
      z-index: 2147483647;
      background: #1f6feb; color: white;
      padding: 6px 16px;
      border-radius: 0 0 8px 8px;
      font-size: 12px; font-weight: 600;
      font-family: -apple-system, sans-serif;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      display: none;
    }
    .ce-inspect-banner.ce-visible { display: flex; align-items: center; gap: 8px; }
    .ce-inspect-banner kbd {
      font-size: 10px; padding: 1px 4px;
      background: rgba(255,255,255,0.2); border-radius: 3px;
    }
  `;
  shadow.appendChild(inspectStyles);

  // Banner shown when inspect mode is active
  const inspectBanner = document.createElement('div');
  inspectBanner.className = 'ce-inspect-banner';
  inspectBanner.innerHTML = '🔍 Inspect Mode — hover any element to see source code <kbd>ESC</kbd> to exit';
  shadow.appendChild(inspectBanner);

  function toggleInspectMode() {
    if (inspectActive) exitInspectMode();
    else enterInspectMode();
  }

  function enterInspectMode() {
    if (!inspectOwner || !inspectRepo) {
      // Try loading from storage
      chrome.storage.local.get(['inspectOwner', 'inspectRepo'], (data) => {
        inspectOwner = data.inspectOwner || '';
        inspectRepo = data.inspectRepo || '';
        if (!inspectOwner || !inspectRepo) {
          alert('Codebase Explorer: Set owner/repo in the DevTools panel or extension popup first.');
          return;
        }
        doEnterInspect();
      });
      return;
    }
    doEnterInspect();
  }

  function doEnterInspect() {
    inspectActive = true;
    inspectBanner.classList.add('ce-visible');
    document.addEventListener('mouseover', onInspectHover, true);
    document.addEventListener('mouseout', onInspectOut, true);
    document.addEventListener('click', onInspectClick, true);
    document.addEventListener('keydown', onInspectKey, true);
  }

  function exitInspectMode() {
    inspectActive = false;
    inspectBanner.classList.remove('ce-visible');
    inspectHighlight.style.display = 'none';
    inspectTooltip.classList.remove('ce-visible');
    document.removeEventListener('mouseover', onInspectHover, true);
    document.removeEventListener('mouseout', onInspectOut, true);
    document.removeEventListener('click', onInspectClick, true);
    document.removeEventListener('keydown', onInspectKey, true);
    lastInspectedEl = null;
  }

  function onInspectKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      exitInspectMode();
    }
  }

  function onInspectOut(e) {
    // Hide highlight when leaving element
    if (!e.relatedTarget || e.relatedTarget === HOST) {
      inspectHighlight.style.display = 'none';
    }
  }

  function onInspectClick(e) {
    // Prevent navigation etc. while inspecting
    e.preventDefault();
    e.stopPropagation();
    // Pin the tooltip
  }

  let hoverDebounce = null;

  function onInspectHover(e) {
    const el = e.target;
    if (!el || el === HOST || HOST.contains(el)) return;
    if (el === lastInspectedEl) return;
    lastInspectedEl = el;

    // Draw highlight box
    const rect = el.getBoundingClientRect();
    inspectHighlight.style.display = 'block';
    inspectHighlight.style.top = rect.top + 'px';
    inspectHighlight.style.left = rect.left + 'px';
    inspectHighlight.style.width = rect.width + 'px';
    inspectHighlight.style.height = rect.height + 'px';

    // Debounce the lookup
    clearTimeout(hoverDebounce);
    hoverDebounce = setTimeout(() => {
      lookupElementSource(el, rect);
    }, 400);
  }

  async function lookupElementSource(el, rect) {
    // Extract element info
    const info = extractElementInfo(el);

    // Position tooltip
    const tooltipX = Math.min(rect.right + 12, window.innerWidth - 500);
    const tooltipY = Math.max(8, Math.min(rect.top, window.innerHeight - 350));
    inspectTooltip.style.left = tooltipX + 'px';
    inspectTooltip.style.top = tooltipY + 'px';

    // Show loading state
    inspectTooltip.classList.add('ce-visible');
    inspectTooltip.innerHTML = `
      <div class="ce-it-header">
        ${info.componentName ? `<span class="ce-it-comp">&lt;${escHtml(info.componentName)}&gt;</span>` : ''}
        <span class="ce-it-tag">&lt;${escHtml(info.tagName)}&gt;</span>
        ${info.componentName ? '<span class="ce-it-badge">React</span>' : ''}
      </div>
      <div class="ce-it-body"><div class="ce-it-loading"><span class="ce-spinner"></span> Searching source…</div></div>
    `;

    // Check cache
    const cacheKey = `${info.componentName || ''}|${info.classNames.join(',')}|${info.textContent?.substring(0,20) || ''}`;
    if (inspectCache.has(cacheKey)) {
      const cached = inspectCache.get(cacheKey);
      renderInspectTooltip(info, cached.results, cached.sourceBranch, cached.repoMeta);
      return;
    }

    // Call API
    try {
      const base = serverUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/api/github/inspect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: inspectOwner,
          repo: inspectRepo,
          componentName: info.componentName,
          className: info.classNames.join(' '),
          tagName: info.tagName,
          textContent: info.textContent,
        }),
      });
      const json = await res.json();
      const results = json.success ? json.data.results : [];
      const sourceBranch = json.data?.sourceBranch || 'main';
      const repoMeta = json.data?.repoMeta || null;
      inspectCache.set(cacheKey, { results, sourceBranch, repoMeta });
      renderInspectTooltip(info, results, sourceBranch, repoMeta);
    } catch (err) {
      inspectTooltip.innerHTML = `
        <div class="ce-it-header">
          <span class="ce-it-tag">&lt;${escHtml(info.tagName)}&gt;</span>
        </div>
        <div class="ce-it-body"><div class="ce-it-loading">⚠️ ${escHtml(err.message)}</div></div>
      `;
    }
  }

  function renderInspectTooltip(info, results, sourceBranch, repoMeta) {
    const branch = sourceBranch || 'main';
    let header = '<div class="ce-it-header">';
    if (info.componentName) {
      header += `<span class="ce-it-comp">&lt;${escHtml(info.componentName)}&gt;</span>`;
    }
    header += `<span class="ce-it-tag">&lt;${escHtml(info.tagName)}${info.id ? '#' + escHtml(info.id) : ''}${info.classNames.length ? '.' + escHtml(info.classNames[0]) : ''}&gt;</span>`;
    if (info.componentName) header += '<span class="ce-it-badge">React</span>';
    header += `<span class="ce-it-branch">🌿 ${escHtml(branch)}</span>`;
    header += '</div>';

    // Repo info row
    let repoRow = '';
    if (repoMeta) {
      repoRow = `<div class="ce-it-repo">`;
      repoRow += `<a href="${escHtml(repoMeta.repoUrl)}" target="_blank" class="ce-it-repo-link">📦 ${escHtml(repoMeta.repoFullName)}</a>`;
      repoRow += `<span class="ce-it-repo-lang">${escHtml(repoMeta.language)}</span>`;
      repoRow += `<span class="ce-it-repo-owner">👤 ${escHtml(repoMeta.repoOwner)}</span>`;
      repoRow += '</div>';
    }

    let body = '<div class="ce-it-body">';

    if (results.length === 0) {
      body += '<div class="ce-it-loading">No source files found for this element</div>';
    } else {
      for (const r of results.slice(0, 2)) {
        const fileBranch = r.branch || branch;
        const githubUrl = r.htmlUrl || `https://github.com/${inspectOwner}/${inspectRepo}/blob/${fileBranch}/${r.filePath}`;
        body += `<div class="ce-it-file">📄 <a class="ce-it-filepath" href="${escHtml(githubUrl)}" target="_blank">${escHtml(r.filePath)}</a></div>`;

        // Blame info
        if (r.blame) {
          const when = r.blame.lastCommitDate ? ceTimeAgo(r.blame.lastCommitDate) : '';
          body += `<div class="ce-it-blame">`;
          body += `<span>✏️ <strong>${escHtml(r.blame.lastCommitAuthor)}</strong>`;
          if (when) body += ` · ${when}`;
          body += `</span>`;
          body += `<span class="ce-it-blame-msg">${escHtml(r.blame.lastCommitMessage.substring(0, 50))}${r.blame.lastCommitMessage.length > 50 ? '…' : ''}</span>`;
          body += '</div>';
        }

        // Team owners
        if (r.teamOwners && r.teamOwners.length > 0) {
          body += `<div class="ce-it-team">👥 ${r.teamOwners.map(o => escHtml(o)).join(', ')}</div>`;
        }

        if (r.snippets && r.snippets.length > 0) {
          body += '<div class="ce-it-code">';
          for (const s of r.snippets.slice(0, 12)) {
            const isHl = info.componentName && s.line.toLowerCase().includes(info.componentName.toLowerCase());
            body += `<div class="ce-it-line ${isHl ? 'ce-hl' : ''}">
              <span class="ce-it-ln">${s.lineNumber}</span>
              <span class="ce-it-lc">${escHtml(s.line)}</span>
            </div>`;
          }
          body += '</div>';
        }
      }
    }
    body += '</div>';

    const footer = `<div class="ce-it-footer">${inspectOwner}/${inspectRepo} · ${escHtml(branch)} branch · ${results.length} file(s) found</div>`;

    inspectTooltip.innerHTML = header + repoRow + body + footer;
  }

  function ceTimeAgo(dateStr) {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const mins = Math.floor(diffMs / 60000);
    if (mins < 60) return mins + 'm ago';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    const days = Math.floor(hrs / 24);
    if (days < 30) return days + 'd ago';
    const months = Math.floor(days / 30);
    if (months < 12) return months + 'mo ago';
    return Math.floor(months / 12) + 'y ago';
  }

  function extractElementInfo(el) {
    let componentName = null;

    // Try React fiber
    const fiberKey = Object.keys(el).find(k =>
      k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
    );
    if (fiberKey) {
      let current = el[fiberKey];
      for (let i = 0; i < 20 && current; i++) {
        if (current.type && typeof current.type === 'function') {
          componentName = current.type.displayName || current.type.name || null;
          if (componentName) break;
        }
        if (current.type && typeof current.type === 'object' && current.type.$$typeof) {
          componentName = current.type.displayName || current.type.render?.displayName || current.type.render?.name || null;
          if (componentName) break;
        }
        current = current.return;
      }
    }

    const classNames = el.className && typeof el.className === 'string'
      ? el.className.split(/\s+/).filter(c => c.length > 2)
      : [];

    const text = (el.textContent || '').trim().split('\n')[0].substring(0, 80);

    return {
      tagName: el.tagName?.toLowerCase() || 'unknown',
      id: el.id || null,
      classNames,
      componentName,
      textContent: text,
    };
  }

  // ── Inspect mode hotkey: Cmd+Shift+I / Ctrl+Shift+I ──────────────
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'i' && !e.altKey) {
      // Only intercept if inspect mode is already active (to exit)
      // Don't override the default DevTools shortcut on first press
      if (inspectActive) {
        e.preventDefault();
        e.stopPropagation();
        exitInspectMode();
      }
    }
  });
})();
