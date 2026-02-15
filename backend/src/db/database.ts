import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(__dirname, '../../data/codebase-explorer.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    initializeDb(db);
  }
  return db;
}

function initializeDb(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS components (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('service','library','frontend','api','database','infra')),
      description TEXT DEFAULT '',
      repo_url TEXT DEFAULT '',
      file_path TEXT DEFAULT '',
      tech_stack TEXT DEFAULT '[]',
      team_owner TEXT DEFAULT '',
      status TEXT DEFAULT 'healthy' CHECK(status IN ('healthy','warning','critical')),
      last_updated TEXT DEFAULT (datetime('now')),
      dependencies TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS edges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      target TEXT NOT NULL,
      relationship TEXT NOT NULL CHECK(relationship IN ('depends_on','calls','imports','publishes_to','reads_from')),
      FOREIGN KEY (source) REFERENCES components(id),
      FOREIGN KEY (target) REFERENCES components(id),
      UNIQUE(source, target, relationship)
    );

    CREATE TABLE IF NOT EXISTS jira_tickets (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL,
      summary TEXT NOT NULL,
      status TEXT DEFAULT 'To Do',
      assignee TEXT DEFAULT '',
      priority TEXT DEFAULT 'Medium',
      url TEXT DEFAULT '',
      component_id TEXT NOT NULL,
      updated TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (component_id) REFERENCES components(id)
    );

    CREATE TABLE IF NOT EXISTS teams (
      name TEXT PRIMARY KEY,
      lead TEXT DEFAULT '',
      members TEXT DEFAULT '[]',
      slack_channel TEXT DEFAULT ''
    );
  `);
}

export function closeDb(): void {
  if (db) {
    db.close();
  }
}
