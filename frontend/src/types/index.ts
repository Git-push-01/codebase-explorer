// ── Component types (mirrors backend) ─────────────────────────────────

export interface Component {
  id: string;
  name: string;
  type: ComponentType;
  description: string;
  repoUrl: string;
  filePath: string;
  techStack: string[];
  teamOwner: string;
  status: HealthStatus;
  lastUpdated: string;
  dependencies: string[];
}

export type ComponentType = 'service' | 'library' | 'frontend' | 'api' | 'database' | 'infra';
export type HealthStatus = 'healthy' | 'warning' | 'critical';

export interface ComponentEdge {
  source: string;
  target: string;
  relationship: 'depends_on' | 'calls' | 'imports' | 'publishes_to' | 'reads_from';
}

export interface JiraTicket {
  id: string;
  key: string;
  summary: string;
  status: string;
  assignee: string;
  priority: string;
  url: string;
  componentId: string;
  updated: string;
}

export interface TeamInfo {
  name: string;
  lead: string;
  members: string[];
  slackChannel: string;
}

export interface ComponentDetails extends Component {
  jiraTickets: JiraTicket[];
  teamInfo: TeamInfo;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// ── Ticket creation ──────────────────────────────────────────────────

export type TicketType = 'Bug' | 'Feature' | 'Spike';

export interface TicketDraft {
  type: TicketType;
  title: string;
  description: string;
  componentId: string;
  componentName: string;
  repoUrl: string;
  teamOwner: string;
  techStack: string[];
  dependencies: string[];
}
