export interface Component {
  id: string;
  name: string;
  type: 'service' | 'library' | 'frontend' | 'api' | 'database' | 'infra';
  description: string;
  repoUrl: string;
  filePath: string;
  techStack: string[];
  teamOwner: string;
  status: 'healthy' | 'warning' | 'critical';
  lastUpdated: string;
  dependencies: string[];
}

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

export interface RepoInfo {
  owner: string;
  repo: string;
  defaultBranch: string;
  description: string;
  codeowners: CodeOwnerEntry[];
  lastCommit: string;
}

export interface CodeOwnerEntry {
  pattern: string;
  owners: string[];
}

export interface ComponentDetails extends Component {
  jiraTickets: JiraTicket[];
  teamInfo: TeamInfo;
  repoInfo: RepoInfo | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
