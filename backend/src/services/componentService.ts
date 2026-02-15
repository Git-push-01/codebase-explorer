import { getDb } from '../db/database';
import type { Component, ComponentEdge, ComponentDetails, JiraTicket, TeamInfo } from '../models/types';

// ── Helpers ─────────────────────────────────────────────────────────────
function rowToComponent(row: any): Component {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    description: row.description,
    repoUrl: row.repo_url,
    filePath: row.file_path,
    techStack: JSON.parse(row.tech_stack || '[]'),
    teamOwner: row.team_owner,
    status: row.status,
    lastUpdated: row.last_updated,
    dependencies: JSON.parse(row.dependencies || '[]'),
  };
}

function rowToTicket(row: any): JiraTicket {
  return {
    id: row.id,
    key: row.key,
    summary: row.summary,
    status: row.status,
    assignee: row.assignee,
    priority: row.priority,
    url: row.url,
    componentId: row.component_id,
    updated: row.updated,
  };
}

function rowToTeam(row: any): TeamInfo {
  return {
    name: row.name,
    lead: row.lead,
    members: JSON.parse(row.members || '[]'),
    slackChannel: row.slack_channel,
  };
}

// ── Queries ─────────────────────────────────────────────────────────────

export function getAllComponents(): Component[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM components ORDER BY name').all();
  return rows.map(rowToComponent);
}

export function getComponentById(id: string): Component | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM components WHERE id = ?').get(id);
  return row ? rowToComponent(row) : null;
}

export function getAllEdges(): ComponentEdge[] {
  const db = getDb();
  return db.prepare('SELECT source, target, relationship FROM edges').all() as ComponentEdge[];
}

export function getEdgesForComponent(componentId: string): ComponentEdge[] {
  const db = getDb();
  return db
    .prepare('SELECT source, target, relationship FROM edges WHERE source = ? OR target = ?')
    .all(componentId, componentId) as ComponentEdge[];
}

export function getTicketsForComponent(componentId: string): JiraTicket[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM jira_tickets WHERE component_id = ? ORDER BY updated DESC').all(componentId);
  return rows.map(rowToTicket);
}

export function getAllTickets(): JiraTicket[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM jira_tickets ORDER BY updated DESC').all();
  return rows.map(rowToTicket);
}

export function getTeam(name: string): TeamInfo | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM teams WHERE name = ?').get(name);
  return row ? rowToTeam(row) : null;
}

export function getAllTeams(): TeamInfo[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM teams ORDER BY name').all();
  return rows.map(rowToTeam);
}

export function getComponentDetails(id: string): ComponentDetails | null {
  const component = getComponentById(id);
  if (!component) return null;

  const jiraTickets = getTicketsForComponent(id);
  const teamInfo = getTeam(component.teamOwner) || {
    name: component.teamOwner,
    lead: '',
    members: [],
    slackChannel: '',
  };

  return {
    ...component,
    jiraTickets,
    teamInfo,
    repoInfo: null, // populated via GitHub API at runtime
  };
}

export function searchComponents(query: string): Component[] {
  const db = getDb();
  const pattern = `%${query}%`;
  const rows = db
    .prepare(
      `SELECT * FROM components
       WHERE name LIKE ? OR description LIKE ? OR tech_stack LIKE ? OR team_owner LIKE ?
       ORDER BY name`
    )
    .all(pattern, pattern, pattern, pattern);
  return rows.map(rowToComponent);
}

export function getComponentsByTeam(team: string): Component[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM components WHERE team_owner = ? ORDER BY name').all(team);
  return rows.map(rowToComponent);
}

export function getComponentsByStatus(status: string): Component[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM components WHERE status = ? ORDER BY name').all(status);
  return rows.map(rowToComponent);
}

export function getComponentsByType(type: string): Component[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM components WHERE type = ? ORDER BY name').all(type);
  return rows.map(rowToComponent);
}

export function getDependentsOf(componentId: string): Component[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.* FROM components c
       INNER JOIN edges e ON c.id = e.source
       WHERE e.target = ?
       ORDER BY c.name`
    )
    .all(componentId);
  return rows.map(rowToComponent);
}

export function getDependenciesOf(componentId: string): Component[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.* FROM components c
       INNER JOIN edges e ON c.id = e.target
       WHERE e.source = ?
       ORDER BY c.name`
    )
    .all(componentId);
  return rows.map(rowToComponent);
}
