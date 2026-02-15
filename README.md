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
│       ├── routes/         # API route handlers
│       └── services/       # GitHub, Jira, component services
├── frontend/
│   └── src/
│       ├── components/     # React components (Visualizer, Sidebar, etc.)
│       ├── hooks/          # Custom hooks (useComponentData, useGitHub, useJira)
│       ├── styles/         # Tailwind & global styles
│       ├── types/          # Shared TypeScript types
│       └── utils/          # Helper utilities
└── package.json            # Root workspace scripts
```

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

### API Endpoints

| Method | Endpoint                          | Description                  |
| ------ | --------------------------------- | ---------------------------- |
| GET    | `/api/components`                 | List all components          |
| POST   | `/api/components/discover`        | Auto-discover from GitHub    |
| GET    | `/api/github/repos/:owner/:repo`  | Get repo details & CODEOWNERS |
| GET    | `/api/jira/tickets/:component`    | Get Jira tickets for a component |

## License

MIT
