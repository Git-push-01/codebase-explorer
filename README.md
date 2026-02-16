# Codebase Explorer

A **browser extension** that helps non-technical PMs and Designers understand their codebase architecture by visualizing components and services with hover details including team ownership, project tickets, and code logic. Works as a plugin you install in Chrome/Edge/Firefox — no separate app to open.

## Architecture

Codebase Explorer is **platform-agnostic** — it connects to whichever code hosting and project management tools your team already uses:

| Category             | Supported (MVP)       | Planned                          |
| -------------------- | --------------------- | -------------------------------- |
| **Code Hosting**     | GitHub                | GitLab, Bitbucket, Azure DevOps  |
| **Project Tracking** | Jira                  | Linear, Asana, Monday, Shortcut  |
| **Chat/Notify**      | —                     | Slack, Microsoft Teams           |
| **AI Summaries**     | —                     | OpenAI GPT-4, Anthropic Claude   |

All integrations go through a **provider adapter pattern** so adding a new platform means implementing a single interface — no rewiring the whole app.

## Features

- **Browser Extension** — Install once, access from any tab; opens as a sidebar or popup overlay on top of your existing workflow
- **Interactive Visualizer** — Cytoscape.js-powered graph showing components/services and their dependencies
- **Hover Details Panel** (git-blame style) — Hover any component node to see:
  - Repository name & owner
  - Last code change (who changed it, when, commit message)
  - High-level functionality summary of the highlighted component
  - Tech stack badges
  - Health status indicator
  - Team owner & Slack channel
- **"Ask a Question" Action** — Button on every hovered component that opens a dropdown:
  - **Bug** — "I found an issue with this component" → pre-fills a ticket with component context, recent changes, dependencies, and health status
  - **Feature** — "I want to replicate or extend this" → pre-fills a ticket with tech stack, team owner, logic summary, and related components
  - **Spike** — "I need the team to investigate this" → pre-fills a ticket with component details and open questions
  - User adds a short description, then clicks **Create in Jira** to push the ticket directly, or **Copy to Clipboard** to paste into Jira manually
- **Details Sidebar** — Click any node for the full view: team ownership, all linked tickets, repo link, file paths, dependencies, and dependents
- **Search & Filter** — Find components by name, tech stack, team, or status
- **Code Hosting Integration** (GitHub first, then GitLab/Bitbucket) — Fetch repos, parse CODEOWNERS, and auto-discover components
- **Project Tracker Integration** (Jira first, then Linear/Asana) — View and create tickets directly from the visualizer
- **Status Overview** — See health indicators (healthy / warning / critical) at a glance

## MVP Scope

The MVP runs **locally only** — no cloud deployment, no public hosting. This keeps it simple and safe for testing:

- Scans **local repos** on your machine (via local Git)
- Backend runs on `localhost:3001`
- Extension UI loads from `localhost:5173` (Vite dev server)
- Connects to a **free Jira Cloud account** for ticket creation
- Connects to **GitHub** for repo metadata and CODEOWNERS

### Free Account Setup (Required for MVP)

| Service | Free Tier | What You Need |
| ------- | --------- | ------------- |
| **Jira** | Free for up to 10 users at [atlassian.com/software/jira/free](https://www.atlassian.com/software/jira/free) | Create a project, generate an API token at [id.atlassian.com](https://id.atlassian.com/manage-profile/security/api-tokens) |
| **GitHub** | Free for public/private repos | Generate a personal access token at GitHub → Settings → Developer Settings → Tokens |
| **Jira ↔ GitHub** | Free integration | Install "GitHub for Jira" from the Atlassian Marketplace in your Jira project settings |

## Tech Stack

| Layer              | Technology                              |
| ------------------ | --------------------------------------- |
| Extension Shell    | Chrome Extension Manifest V3 (cross-browser via WebExtension API) |
| Extension UI       | React 18, TypeScript, Tailwind CSS, Cytoscape.js |
| Backend API        | Node.js, Express                        |
| Provider Adapters  | Octokit (GitHub), Jira REST API, more planned |
| Database           | SQLite (via better-sqlite3)             |
| Build              | Vite                                    |

## Project Structure

```
codebase-explorer/
├── backend/
│   └── src/
│       ├── db/            # SQLite database & seed data
│       ├── middleware/     # Express middleware
│       ├── models/         # TypeScript interfaces
│       ├── routes/         # API route handlers (components, github, jira)
│       └── services/       # GitHub, Jira, component services
├── extension/
│   ├── manifest.json       # Chrome extension manifest (v3)
│   ├── popup.html/js       # Extension toolbar popup
│   ├── content.js          # Content script (inject inspect mode on pages)
│   ├── background.js       # Background service worker
│   ├── devtools.html/js    # DevTools entry point
│   └── panel.html/js       # DevTools "Codebase Explorer" panel
├── frontend/
│   └── src/
│       ├── components/     # React components (Visualizer, Sidebar, etc.)
│       ├── hooks/          # Custom hooks (useComponentData, useGitHub, useJira)
│       ├── styles/         # Tailwind & global styles
│       ├── types/          # Shared TypeScript types
│       └── utils/          # Helper utilities
└── package.json            # Root workspace scripts
```

## What's New (v0.3.0)

### Inspect Mode — Hover Any Element to See Source Code
Hover over any element on a live website and instantly see the **actual source code** from the GitHub repository, including:

- **Source file path** — which `.tsx`, `.jsx`, or `.css` file renders this element
- **Code preview** — the relevant lines of code, not minified output
- **Git blame** — who last changed this file, when, and the commit message
- **Team ownership** — which team/person owns this file (from CODEOWNERS)
- **Repo info** — repository name, owner, language, and direct GitHub links
- **Auto source branch detection** — automatically finds the branch with real source code (e.g. `master`) even if the default branch is a deploy branch like `gh-pages`

**Two ways to inspect:**
1. **Hover Mode** — Press `Cmd+Shift+J` (Mac) / `Ctrl+Shift+J` (Win) to enter inspect mode on any page. Hover any element to see a tooltip with source code, blame, and ownership info.
2. **DevTools Panel** — Open Chrome DevTools → click the **"Codebase Explorer"** tab. Select any element in the Elements panel and the source code panel updates automatically.

### DevTools Panel
A dedicated panel inside Chrome DevTools that shows:
- Repo metadata banner (name, owner, language)
- Source branch indicator
- Code snippets with line numbers and syntax highlighting
- Git blame (last author, commit date, commit message)
- Team ownership from CODEOWNERS
- Full file toggle and direct GitHub links

---

## Getting Started

### Prerequisites

- Node.js 18+
- npm 9+

### Installation

```bash
# Clone the repo
git clone https://github.com/Git-push-01/codebase-explorer.git
cd codebase-explorer

# Install all dependencies (root + backend + frontend)
npm run install:all
```

### Environment Variables

Copy the example env file and fill in your tokens:

```bash
cp backend/.env.example backend/.env
```

| Variable         | Description                    |
| ---------------- | ------------------------------ |
| `PORT`           | Backend server port (default: 3001) |
| `GITHUB_TOKEN`   | GitHub personal access token   |
| `JIRA_BASE_URL`  | Your Jira instance URL         |
| `JIRA_EMAIL`     | Jira account email             |
| `JIRA_API_TOKEN` | Jira API token                 |

### Running Locally

```bash
# Start both backend and frontend in dev mode
npm run dev

# Or run them separately:
npm run dev:backend   # Express server on http://localhost:3001
npm run dev:frontend  # Vite dev server on http://localhost:5173
```

---

## Step-by-Step Setup Guide (for Non-Developers)

If you're a PM, Designer, or anyone who just wants to use this tool without deep technical knowledge, follow these steps:

### 1. Install Node.js

You need Node.js to run the backend server.

1. Go to [nodejs.org](https://nodejs.org)
2. Download the **LTS** version (the big green button)
3. Run the installer — keep all defaults, just click Next/Continue
4. To verify it worked, open **Terminal** (Mac) or **Command Prompt** (Windows) and type:
   ```
   node --version
   ```
   You should see something like `v20.x.x`

### 2. Download the Project

1. Open **Terminal** (Mac) or **Command Prompt** (Windows)
2. Navigate to where you want to save it (e.g., your Desktop):
   ```
   cd ~/Desktop
   ```
3. Download the project:
   ```
   git clone https://github.com/Git-push-01/codebase-explorer.git
   cd codebase-explorer
   ```
4. Install everything:
   ```
   npm run install:all
   ```
   This may take 1-2 minutes. Wait until it finishes.

### 3. Get a GitHub Token

The tool needs a GitHub token to read your repositories.

1. Go to [github.com/settings/tokens](https://github.com/settings/tokens)
2. Click **"Generate new token (classic)"**
3. Give it a name like `codebase-explorer`
4. Under **Scopes**, check: `repo` (full repo access)
5. Click **Generate token**
6. **Copy the token immediately** — you won't see it again!

### 4. Configure the Token

1. In Terminal, make sure you're in the project folder (`codebase-explorer`)
2. Create the settings file:
   ```
   cp backend/.env.example backend/.env
   ```
3. Open the file `backend/.env` in any text editor (TextEdit, Notepad, VS Code)
4. Add your token:
   ```
   GITHUB_TOKEN=ghp_your_token_here
   ```
5. Save and close

### 5. Start the Backend Server

```
npm run dev:backend
```

Leave this terminal window open — the server needs to stay running. You should see a message like `Server running on port 3001`.

### 6. Install the Chrome Extension

1. Open Chrome → go to `chrome://extensions/`
2. Turn on **"Developer mode"** (toggle in the top-right corner)
3. Click **"Load unpacked"**
4. Navigate to the `extension/` folder inside the project and select it
5. You should see **Codebase Explorer** appear in your extensions list
6. Pin it to your toolbar by clicking the puzzle piece icon → click the pin next to Codebase Explorer

### 7. Configure the Extension

1. Click the **Codebase Explorer** icon in your toolbar
2. The popup should show **"Connected"** (green dot) — this means the backend is running
3. Under **"Connected Repo"**, enter:
   - **Owner**: your GitHub username (e.g., `Git-push-01`)
   - **Repo**: the repository name (e.g., `myportfolioapp`)
4. Click **Save**

### 8. Start Inspecting!

1. Go to any website that corresponds to the repo you configured
2. Press **`Cmd+Shift+J`** (Mac) or **`Ctrl+Shift+J`** (Windows)
3. A blue banner appears: **"Inspect Mode"**
4. **Hover over any element** — a tooltip appears showing:
   - The source file (e.g., `components/Hero.tsx`)
   - Who last edited it and when
   - Which team owns it
   - The actual code
5. Click any file link to open it directly on GitHub
6. Press **`Escape`** to exit inspect mode

### Tips

- **No results?** Make sure the repo owner/name are correct in the popup settings
- **Seeing minified code?** The tool auto-detects the source branch — if your code is on `master` but deploys to `gh-pages`, it will automatically look at `master`
- **Want to use DevTools instead?** Open DevTools (`Cmd+Option+I`), then click the **"Codebase Explorer"** tab — select any element in the Elements panel to see its source code

---

### API Endpoints

| Method | Endpoint                          | Description                  |
| ------ | --------------------------------- | ---------------------------- |
| GET    | `/api/components`                 | List all components          |
| POST   | `/api/components/discover`        | Auto-discover from GitHub    |
| GET    | `/api/github/repos/:owner/:repo`  | Get repo details & CODEOWNERS |
| GET    | `/api/github/repos/:owner/:repo/branches` | List branches & detect source branch |
| POST   | `/api/github/inspect`             | Map a DOM element to source code (blame, team, snippets) |
| GET    | `/api/github/repos/:owner/:repo/file?path=` | Get file content from repo |
| GET    | `/api/jira/tickets/:component`    | Get Jira tickets for a component |

## Roadmap

- [ ] Jira integration — create tickets directly from inspect mode
- [ ] AI-powered code summaries (GPT-4 / Claude)
- [ ] GitLab & Bitbucket support
- [ ] Slack notifications for component changes
- [ ] Shareable component reports

## License

MIT
