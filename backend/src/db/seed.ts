import { getDb } from '../db/database';
import type {
  Component,
  ComponentEdge,
  JiraTicket,
  TeamInfo,
  CodeOwnerEntry,
} from '../models/types';

// ── Seed mock data ──────────────────────────────────────────────────────
export function seedMockData(): void {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as cnt FROM components').get() as { cnt: number };
  if (count.cnt > 0) return; // already seeded

  const components: Component[] = [
    {
      id: 'user-service',
      name: 'User Service',
      type: 'service',
      description: 'Handles user authentication, registration, and profile management. Exposes REST endpoints consumed by the web frontend.',
      repoUrl: 'https://github.com/acme/user-service',
      filePath: 'services/user-service',
      techStack: ['Node.js', 'Express', 'PostgreSQL', 'JWT'],
      teamOwner: 'Platform',
      status: 'healthy',
      lastUpdated: '2026-02-14T10:30:00Z',
      dependencies: ['database-primary', 'auth-library'],
    },
    {
      id: 'web-frontend',
      name: 'Web Frontend',
      type: 'frontend',
      description: 'Main customer-facing SPA built with React. Communicates with the API gateway for all backend operations.',
      repoUrl: 'https://github.com/acme/web-frontend',
      filePath: 'apps/web',
      techStack: ['React', 'TypeScript', 'Tailwind CSS', 'Vite'],
      teamOwner: 'Frontend',
      status: 'healthy',
      lastUpdated: '2026-02-15T08:00:00Z',
      dependencies: ['api-gateway', 'design-system'],
    },
    {
      id: 'api-gateway',
      name: 'API Gateway',
      type: 'api',
      description: 'Central API gateway that routes requests to downstream micro-services and handles rate limiting, auth verification.',
      repoUrl: 'https://github.com/acme/api-gateway',
      filePath: 'services/api-gateway',
      techStack: ['Node.js', 'Express', 'Redis'],
      teamOwner: 'Platform',
      status: 'healthy',
      lastUpdated: '2026-02-13T16:45:00Z',
      dependencies: ['user-service', 'order-service', 'notification-service'],
    },
    {
      id: 'order-service',
      name: 'Order Service',
      type: 'service',
      description: 'Manages the full lifecycle of customer orders including creation, payment processing, and fulfillment tracking.',
      repoUrl: 'https://github.com/acme/order-service',
      filePath: 'services/order-service',
      techStack: ['Java', 'Spring Boot', 'PostgreSQL', 'Kafka'],
      teamOwner: 'Commerce',
      status: 'warning',
      lastUpdated: '2026-02-12T14:20:00Z',
      dependencies: ['database-primary', 'payment-service', 'notification-service'],
    },
    {
      id: 'payment-service',
      name: 'Payment Service',
      type: 'service',
      description: 'Integrates with Stripe and PayPal. Handles payment intents, refunds, and webhook processing.',
      repoUrl: 'https://github.com/acme/payment-service',
      filePath: 'services/payment-service',
      techStack: ['Python', 'FastAPI', 'Stripe SDK'],
      teamOwner: 'Commerce',
      status: 'healthy',
      lastUpdated: '2026-02-10T11:00:00Z',
      dependencies: ['database-primary'],
    },
    {
      id: 'notification-service',
      name: 'Notification Service',
      type: 'service',
      description: 'Sends emails, push notifications, and SMS via multiple providers. Consumed by other services through Kafka topics.',
      repoUrl: 'https://github.com/acme/notification-service',
      filePath: 'services/notification-service',
      techStack: ['Node.js', 'Express', 'Kafka', 'SendGrid'],
      teamOwner: 'Platform',
      status: 'critical',
      lastUpdated: '2026-02-11T09:15:00Z',
      dependencies: ['message-queue'],
    },
    {
      id: 'database-primary',
      name: 'Primary Database',
      type: 'database',
      description: 'Main PostgreSQL instance used by multiple services. Handles transactional data for users, orders, and payments.',
      repoUrl: 'https://github.com/acme/infra',
      filePath: 'infra/database',
      techStack: ['PostgreSQL', 'PgBouncer'],
      teamOwner: 'Infrastructure',
      status: 'healthy',
      lastUpdated: '2026-02-14T22:00:00Z',
      dependencies: [],
    },
    {
      id: 'message-queue',
      name: 'Message Queue',
      type: 'infra',
      description: 'Kafka cluster for async inter-service communication. Handles event sourcing and CQRS patterns.',
      repoUrl: 'https://github.com/acme/infra',
      filePath: 'infra/kafka',
      techStack: ['Kafka', 'Zookeeper'],
      teamOwner: 'Infrastructure',
      status: 'healthy',
      lastUpdated: '2026-02-13T18:30:00Z',
      dependencies: [],
    },
    {
      id: 'auth-library',
      name: 'Auth Library',
      type: 'library',
      description: 'Shared authentication library providing JWT validation, RBAC helpers, and middleware for Express services.',
      repoUrl: 'https://github.com/acme/auth-library',
      filePath: 'libs/auth',
      techStack: ['TypeScript', 'JWT', 'bcrypt'],
      teamOwner: 'Platform',
      status: 'healthy',
      lastUpdated: '2026-02-08T15:00:00Z',
      dependencies: [],
    },
    {
      id: 'design-system',
      name: 'Design System',
      type: 'library',
      description: 'Shared UI component library (buttons, forms, modals) used across all frontend applications. Published as an npm package.',
      repoUrl: 'https://github.com/acme/design-system',
      filePath: 'libs/design-system',
      techStack: ['React', 'TypeScript', 'Storybook', 'Tailwind CSS'],
      teamOwner: 'Frontend',
      status: 'healthy',
      lastUpdated: '2026-02-09T12:00:00Z',
      dependencies: [],
    },
    {
      id: 'analytics-service',
      name: 'Analytics Service',
      type: 'service',
      description: 'Collects and processes product analytics events. Provides dashboards and reports for the business team.',
      repoUrl: 'https://github.com/acme/analytics-service',
      filePath: 'services/analytics',
      techStack: ['Python', 'Flask', 'ClickHouse', 'dbt'],
      teamOwner: 'Data',
      status: 'healthy',
      lastUpdated: '2026-02-14T07:45:00Z',
      dependencies: ['message-queue', 'database-primary'],
    },
    {
      id: 'admin-dashboard',
      name: 'Admin Dashboard',
      type: 'frontend',
      description: 'Internal tool for operations team. Manages users, orders, system config and monitoring dashboards.',
      repoUrl: 'https://github.com/acme/admin-dashboard',
      filePath: 'apps/admin',
      techStack: ['React', 'TypeScript', 'Material UI'],
      teamOwner: 'Internal Tools',
      status: 'warning',
      lastUpdated: '2026-02-07T10:00:00Z',
      dependencies: ['api-gateway', 'design-system'],
    },
  ];

  const edges: ComponentEdge[] = [
    { source: 'web-frontend', target: 'api-gateway', relationship: 'calls' },
    { source: 'admin-dashboard', target: 'api-gateway', relationship: 'calls' },
    { source: 'api-gateway', target: 'user-service', relationship: 'calls' },
    { source: 'api-gateway', target: 'order-service', relationship: 'calls' },
    { source: 'api-gateway', target: 'notification-service', relationship: 'calls' },
    { source: 'user-service', target: 'database-primary', relationship: 'reads_from' },
    { source: 'user-service', target: 'auth-library', relationship: 'imports' },
    { source: 'order-service', target: 'database-primary', relationship: 'reads_from' },
    { source: 'order-service', target: 'payment-service', relationship: 'calls' },
    { source: 'order-service', target: 'notification-service', relationship: 'publishes_to' },
    { source: 'payment-service', target: 'database-primary', relationship: 'reads_from' },
    { source: 'notification-service', target: 'message-queue', relationship: 'reads_from' },
    { source: 'web-frontend', target: 'design-system', relationship: 'imports' },
    { source: 'admin-dashboard', target: 'design-system', relationship: 'imports' },
    { source: 'analytics-service', target: 'message-queue', relationship: 'reads_from' },
    { source: 'analytics-service', target: 'database-primary', relationship: 'reads_from' },
    { source: 'order-service', target: 'message-queue', relationship: 'publishes_to' },
  ];

  const jiraTickets: JiraTicket[] = [
    { id: 'jira-1', key: 'PLAT-101', summary: 'Migrate user service to Node 22', status: 'In Progress', assignee: 'Alice Chen', priority: 'High', url: 'https://acme.atlassian.net/browse/PLAT-101', componentId: 'user-service', updated: '2026-02-14T10:00:00Z' },
    { id: 'jira-2', key: 'PLAT-102', summary: 'Add rate limiting to API gateway', status: 'To Do', assignee: 'Bob Kim', priority: 'Medium', url: 'https://acme.atlassian.net/browse/PLAT-102', componentId: 'api-gateway', updated: '2026-02-13T09:00:00Z' },
    { id: 'jira-3', key: 'COM-210', summary: 'Fix order status webhook timeout', status: 'In Progress', assignee: 'Carol Wu', priority: 'Critical', url: 'https://acme.atlassian.net/browse/COM-210', componentId: 'order-service', updated: '2026-02-12T16:00:00Z' },
    { id: 'jira-4', key: 'COM-211', summary: 'Add PayPal support', status: 'To Do', assignee: 'Dan Patel', priority: 'High', url: 'https://acme.atlassian.net/browse/COM-211', componentId: 'payment-service', updated: '2026-02-11T11:00:00Z' },
    { id: 'jira-5', key: 'PLAT-105', summary: 'Fix email delivery failures', status: 'In Progress', assignee: 'Eve Nguyen', priority: 'Critical', url: 'https://acme.atlassian.net/browse/PLAT-105', componentId: 'notification-service', updated: '2026-02-11T08:00:00Z' },
    { id: 'jira-6', key: 'FE-340', summary: 'Redesign checkout flow', status: 'In Progress', assignee: 'Frank Liu', priority: 'High', url: 'https://acme.atlassian.net/browse/FE-340', componentId: 'web-frontend', updated: '2026-02-15T07:00:00Z' },
    { id: 'jira-7', key: 'FE-341', summary: 'Add dark mode support', status: 'To Do', assignee: 'Grace Park', priority: 'Low', url: 'https://acme.atlassian.net/browse/FE-341', componentId: 'web-frontend', updated: '2026-02-10T15:00:00Z' },
    { id: 'jira-8', key: 'FE-350', summary: 'Update button component API', status: 'Done', assignee: 'Grace Park', priority: 'Medium', url: 'https://acme.atlassian.net/browse/FE-350', componentId: 'design-system', updated: '2026-02-09T12:00:00Z' },
    { id: 'jira-9', key: 'DATA-50', summary: 'Build funnel analytics dashboard', status: 'In Progress', assignee: 'Hank Ross', priority: 'Medium', url: 'https://acme.atlassian.net/browse/DATA-50', componentId: 'analytics-service', updated: '2026-02-14T06:00:00Z' },
    { id: 'jira-10', key: 'IT-80', summary: 'Upgrade admin dashboard to React 19', status: 'To Do', assignee: 'Ivy Tan', priority: 'Medium', url: 'https://acme.atlassian.net/browse/IT-80', componentId: 'admin-dashboard', updated: '2026-02-07T10:00:00Z' },
    { id: 'jira-11', key: 'INFRA-30', summary: 'Kafka cluster version upgrade', status: 'To Do', assignee: 'Jack Mora', priority: 'High', url: 'https://acme.atlassian.net/browse/INFRA-30', componentId: 'message-queue', updated: '2026-02-13T18:00:00Z' },
  ];

  const teams: TeamInfo[] = [
    { name: 'Platform', lead: 'Alice Chen', members: ['Alice Chen', 'Bob Kim', 'Eve Nguyen'], slackChannel: '#team-platform' },
    { name: 'Frontend', lead: 'Frank Liu', members: ['Frank Liu', 'Grace Park'], slackChannel: '#team-frontend' },
    { name: 'Commerce', lead: 'Carol Wu', members: ['Carol Wu', 'Dan Patel'], slackChannel: '#team-commerce' },
    { name: 'Infrastructure', lead: 'Jack Mora', members: ['Jack Mora'], slackChannel: '#team-infra' },
    { name: 'Data', lead: 'Hank Ross', members: ['Hank Ross'], slackChannel: '#team-data' },
    { name: 'Internal Tools', lead: 'Ivy Tan', members: ['Ivy Tan'], slackChannel: '#team-internal-tools' },
  ];

  // Insert data inside a transaction
  const insertComponent = db.prepare(`
    INSERT OR IGNORE INTO components (id, name, type, description, repo_url, file_path, tech_stack, team_owner, status, last_updated, dependencies)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertEdge = db.prepare(`
    INSERT OR IGNORE INTO edges (source, target, relationship) VALUES (?, ?, ?)
  `);
  const insertTicket = db.prepare(`
    INSERT OR IGNORE INTO jira_tickets (id, key, summary, status, assignee, priority, url, component_id, updated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertTeam = db.prepare(`
    INSERT OR IGNORE INTO teams (name, lead, members, slack_channel) VALUES (?, ?, ?, ?)
  `);

  const seed = db.transaction(() => {
    for (const c of components) {
      insertComponent.run(c.id, c.name, c.type, c.description, c.repoUrl, c.filePath, JSON.stringify(c.techStack), c.teamOwner, c.status, c.lastUpdated, JSON.stringify(c.dependencies));
    }
    for (const e of edges) {
      insertEdge.run(e.source, e.target, e.relationship);
    }
    for (const t of jiraTickets) {
      insertTicket.run(t.id, t.key, t.summary, t.status, t.assignee, t.priority, t.url, t.componentId, t.updated);
    }
    for (const tm of teams) {
      insertTeam.run(tm.name, tm.lead, JSON.stringify(tm.members), tm.slackChannel);
    }
  });

  seed();
  console.log('✓ Mock data seeded');
}
