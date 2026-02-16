// ====================================================================
// Codebase Explorer — DevTools Panel Script
// Watches the selected element in the Elements panel and maps it
// back to source code in the connected GitHub repo.
// ====================================================================

const contentEl = document.getElementById('content');
const elementInfoEl = document.getElementById('element-info');
const cfgOwner = document.getElementById('cfg-owner');
const cfgRepo  = document.getElementById('cfg-repo');
const cfgSave  = document.getElementById('cfg-save');

let serverUrl = 'http://localhost:3001';
let owner = '';
let repo = '';
let debounceTimer = null;

// ── Config persistence ──────────────────────────────────────────────

chrome.storage.local.get(['serverUrl', 'inspectOwner', 'inspectRepo'], (data) => {
  serverUrl = data.serverUrl || 'http://localhost:3001';
  owner = data.inspectOwner || '';
  repo = data.inspectRepo || '';
  cfgOwner.value = owner;
  cfgRepo.value = repo;
});

cfgSave.addEventListener('click', () => {
  owner = cfgOwner.value.trim();
  repo = cfgRepo.value.trim();
  chrome.storage.local.set({ inspectOwner: owner, inspectRepo: repo });
  cfgSave.textContent = 'Saved ✓';
  setTimeout(() => { cfgSave.textContent = 'Save'; }, 1500);
  // Re-inspect current element
  inspectSelected();
});

// ── Watch element selection in DevTools Elements panel ───────────────

chrome.devtools.panels.elements.onSelectionChanged.addListener(() => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(inspectSelected, 300);
});

function inspectSelected() {
  if (!owner || !repo) {
    contentEl.innerHTML = `
      <div class="state-msg">
        <div class="icon">⚙️</div>
        <p>Configure the <strong>owner/repo</strong> above to connect to a GitHub repository.</p>
      </div>`;
    return;
  }

  // Evaluate in the context of the inspected page to extract element info
  chrome.devtools.inspectedWindow.eval(
    `(function() {
      var el = $0;
      if (!el) return null;

      // Try to find React component name via fiber
      var componentName = null;
      var fiberKey = Object.keys(el).find(function(k) {
        return k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$');
      });
      if (fiberKey) {
        var fiber = el[fiberKey];
        // Walk up the fiber tree to find the nearest function/class component
        var current = fiber;
        for (var i = 0; i < 20 && current; i++) {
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

      // Also try _reactRootContainer for older React
      if (!componentName) {
        var root = el.closest('[data-reactroot]');
        if (root) componentName = 'ReactRoot';
      }

      // Collect class names — filter out hashed/generated ones
      var classNames = el.className && typeof el.className === 'string'
        ? el.className.split(/\\s+/).filter(function(c) { return c.length > 2; })
        : [];

      // Collect data attributes
      var dataAttrs = {};
      if (el.dataset) {
        for (var key in el.dataset) {
          dataAttrs[key] = el.dataset[key];
        }
      }

      // Get text content (first line, trimmed)
      var text = (el.textContent || '').trim().split('\\n')[0].substring(0, 80);

      // Get computed styles summary
      var styles = window.getComputedStyle(el);
      var styleInfo = {
        display: styles.display,
        position: styles.position,
        width: styles.width,
        height: styles.height,
        color: styles.color,
        background: styles.backgroundColor,
        font: styles.fontSize + ' ' + styles.fontFamily.split(',')[0],
      };

      return {
        tagName: el.tagName.toLowerCase(),
        id: el.id || null,
        classNames: classNames,
        componentName: componentName,
        textContent: text,
        dataAttributes: dataAttrs,
        attributes: Array.from(el.attributes).map(function(a) { return { name: a.name, value: a.value.substring(0, 100) }; }),
        childCount: el.children.length,
        styleInfo: styleInfo,
      };
    })()`,
    (result, error) => {
      if (error || !result) {
        elementInfoEl.style.display = 'none';
        contentEl.innerHTML = `
          <div class="state-msg">
            <div class="icon">👆</div>
            <p>Select an element in the Elements panel to inspect it.</p>
          </div>`;
        return;
      }
      showElementInfo(result);
      lookupSource(result);
    }
  );
}

// ── Show element info bar ────────────────────────────────────────────

function showElementInfo(info) {
  elementInfoEl.style.display = '';
  let html = '<div class="element-tag">';

  if (info.componentName) {
    html += `<span class="component-name">&lt;${esc(info.componentName)}&gt;</span> → `;
  }

  html += `&lt;${esc(info.tagName)}`;
  if (info.id) html += ` <span class="attr-name">id</span>=<span class="attr-value">"${esc(info.id)}"</span>`;
  if (info.classNames.length) {
    html += ` <span class="attr-name">class</span>=<span class="attr-value">"${esc(info.classNames.slice(0, 3).join(' '))}${info.classNames.length > 3 ? '…' : ''}"</span>`;
  }
  html += '&gt;</div>';

  html += '<div class="element-meta">';
  if (info.componentName) html += `<span class="badge">⚛ ${esc(info.componentName)}</span>`;
  html += `<span>${info.childCount} children</span>`;
  if (info.textContent) html += `<span>"${esc(info.textContent.substring(0, 40))}${info.textContent.length > 40 ? '…' : ''}"</span>`;
  html += '</div>';

  elementInfoEl.innerHTML = html;
}

// ── Look up source code from GitHub ──────────────────────────────────

async function lookupSource(info) {
  contentEl.innerHTML = `
    <div class="state-msg">
      <span class="spinner"></span>
      <p style="margin-top:8px">Searching source code in <strong>${esc(owner)}/${esc(repo)}</strong>…</p>
      <p style="font-size:11px;color:#8b949e;margin-top:4px">Auto-detecting source branch…</p>
    </div>`;

  try {
    const base = serverUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/api/github/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner,
        repo,
        componentName: info.componentName,
        className: info.classNames.join(' '),
        tagName: info.tagName,
        textContent: info.textContent,
        dataAttributes: info.dataAttributes,
      }),
    });

    const json = await res.json();
    const sourceBranch = json.data?.sourceBranch || 'main';
    const repoMeta = json.data?.repoMeta || null;

    if (!json.success || !json.data.results.length) {
      contentEl.innerHTML = `
        <div class="no-results">
          <p>No source files found for this element.</p>
          <p style="margin-top:6px;font-size:11px;color:#8b949e">
            Searched <strong>${esc(sourceBranch)}</strong> branch for:
            ${info.componentName ? `component <strong>${esc(info.componentName)}</strong>` : ''}
            ${info.classNames.length ? `classes <strong>${esc(info.classNames.slice(0,3).join(', '))}</strong>` : ''}
            ${!info.componentName && !info.classNames.length && info.textContent ? `text <strong>"${esc(info.textContent.substring(0,30))}"</strong>` : ''}
          </p>
        </div>`;
      return;
    }

    renderResults(json.data.results, info, sourceBranch, repoMeta);
  } catch (err) {
    contentEl.innerHTML = `
      <div class="state-msg">
        <div class="icon">⚠️</div>
        <p>Could not reach backend at <strong>${esc(serverUrl)}</strong></p>
        <p style="font-size:11px;color:#484f58;margin-top:4px">${esc(err.message)}</p>
      </div>`;
  }
}

// ── Render source code results ───────────────────────────────────────

function renderResults(results, info, sourceBranch, repoMeta) {
  // Repo info banner
  let html = '<div class="repo-meta-banner">';
  if (repoMeta) {
    html += `<a class="repo-link" href="${esc(repoMeta.repoUrl)}" target="_blank">📦 ${esc(repoMeta.repoFullName)}</a>`;
    html += `<span class="meta-sep">·</span>`;
    html += `<span class="meta-lang">${esc(repoMeta.language)}</span>`;
    html += `<span class="meta-sep">·</span>`;
    html += `<span class="meta-owner">👤 ${esc(repoMeta.repoOwner)}</span>`;
  } else {
    html += `<span>📦 ${esc(owner)}/${esc(repo)}</span>`;
  }
  html += '</div>';

  html += `<div class="branch-banner">
    <span class="branch-icon">🌿</span>
    Source from <strong>${esc(sourceBranch)}</strong> branch
    <span style="color:#8b949e;margin-left:8px">${results.length} file${results.length !== 1 ? 's' : ''} found</span>
  </div>`;

  for (const result of results) {
    const matchLabel = result.type === 'component' ? 'Component Match'
      : result.type === 'className' ? 'Class Match'
      : result.type === 'relatedComponent' ? 'Related Component'
      : 'Text Match';
    const matchClass = result.type === 'component' ? 'match-component'
      : result.type === 'className' ? 'match-classname'
      : result.type === 'relatedComponent' ? 'match-related'
      : 'match-textcontent';

    const branch = result.branch || sourceBranch || 'main';
    const githubUrl = result.htmlUrl || `https://github.com/${owner}/${repo}/blob/${branch}/${result.filePath}`;

    html += `<div class="result-card">`;
    html += `<div class="result-header">
      <a class="result-path" href="${esc(githubUrl)}" target="_blank">📄 ${esc(result.filePath)}</a>
      <span class="result-match-type ${matchClass}">${matchLabel}</span>
    </div>`;

    // Blame & team info
    if (result.blame || result.teamOwners) {
      html += '<div class="result-meta">';
      if (result.blame) {
        const when = result.blame.lastCommitDate ? timeAgo(result.blame.lastCommitDate) : '';
        html += `<span class="meta-blame" title="${esc(result.blame.lastCommitMessage)}">`;
        html += `✏️ <strong>${esc(result.blame.lastCommitAuthor)}</strong>`;
        if (when) html += ` · ${when}`;
        html += ` · <a href="${esc(result.blame.lastCommitUrl)}" target="_blank" style="color:#58a6ff;text-decoration:none">${esc(result.blame.lastCommitSha)}</a>`;
        html += `</span>`;
        html += `<span class="meta-commit-msg" title="${esc(result.blame.lastCommitMessage)}">${esc(result.blame.lastCommitMessage.substring(0, 60))}${result.blame.lastCommitMessage.length > 60 ? '…' : ''}</span>`;
      }
      if (result.teamOwners && result.teamOwners.length > 0) {
        html += `<span class="meta-team">👥 ${result.teamOwners.map(o => esc(o)).join(', ')}</span>`;
      }
      html += '</div>';
    }

    // Show code snippets
    if (result.snippets && result.snippets.length > 0) {
      html += `<div class="code-block">`;
      for (const s of result.snippets) {
        const isHighlight = info.componentName &&
          s.line.toLowerCase().includes(info.componentName.toLowerCase());
        html += `<div class="code-line ${isHighlight ? 'highlight' : ''}">
          <span class="line-number">${s.lineNumber}</span>
          <span class="line-content">${esc(s.line)}</span>
        </div>`;
      }
      html += `</div>`;
    }

    // Full file toggle
    if (result.fullContent) {
      const cardId = `full-${result.filePath.replace(/[^a-zA-Z0-9]/g, '-')}`;
      html += `<button class="toggle-full" onclick="toggleFull('${cardId}')">▸ Show full file (${result.totalLines || '?'} lines)</button>`;
      html += `<div id="${cardId}" class="code-block" style="display:none;max-height:500px;overflow-y:auto;">`;
      const lines = result.fullContent.split('\n');
      for (let i = 0; i < lines.length; i++) {
        html += `<div class="code-line">
          <span class="line-number">${i + 1}</span>
          <span class="line-content">${esc(lines[i])}</span>
        </div>`;
      }
      html += `</div>`;
    }

    html += `</div>`;
  }

  contentEl.innerHTML = html;
}

// ── Toggle full file visibility ──────────────────────────────────────

window.toggleFull = function(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const btn = el.previousElementSibling;
  if (el.style.display === 'none') {
    el.style.display = '';
    if (btn) btn.textContent = '▾ Hide full file';
  } else {
    el.style.display = 'none';
    if (btn) btn.textContent = '▸ Show full file';
  }
};

// ── Utilities ────────────────────────────────────────────────────────

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str || '';
  return d.innerHTML;
}

function timeAgo(dateStr) {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}
