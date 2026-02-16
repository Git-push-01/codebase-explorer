// Jira Service — wraps Jira REST API
// For MVP, falls back to mock data when credentials are not configured.

export interface JiraTicketResult {
  id: string;
  key: string;
  summary: string;
  status: string;
  assignee: string;
  priority: string;
  url: string;
  updated: string;
}

const JIRA_BASE_URL = process.env.JIRA_BASE_URL || '';
const JIRA_EMAIL = process.env.JIRA_EMAIL || '';
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN || '';

function isConfigured(): boolean {
  return Boolean(JIRA_BASE_URL && JIRA_EMAIL && JIRA_API_TOKEN);
}

function headers(): Record<string, string> {
  const encoded = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
  return {
    Authorization: `Basic ${encoded}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

export async function searchTickets(jql: string): Promise<JiraTicketResult[]> {
  if (!isConfigured()) return [];

  const url = `${JIRA_BASE_URL}/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=20&fields=summary,status,assignee,priority,updated`;

  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    console.error(`Jira API error: ${res.status} ${res.statusText}`);
    return [];
  }

  const body = (await res.json()) as any;
  return (body.issues || []).map((issue: any) => ({
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary,
    status: issue.fields.status?.name || 'Unknown',
    assignee: issue.fields.assignee?.displayName || 'Unassigned',
    priority: issue.fields.priority?.name || 'Medium',
    url: `${JIRA_BASE_URL}/browse/${issue.key}`,
    updated: issue.fields.updated,
  }));
}

export async function getTicketsForComponent(componentName: string): Promise<JiraTicketResult[]> {
  const jql = `component = "${componentName}" OR labels = "${componentName}" ORDER BY updated DESC`;
  return searchTickets(jql);
}

export async function getTicketsByProject(projectKey: string): Promise<JiraTicketResult[]> {
  const jql = `project = "${projectKey}" ORDER BY updated DESC`;
  return searchTickets(jql);
}

export interface CreateTicketInput {
  projectKey: string;
  issueType: string; // Bug, Story, Task (Spike)
  summary: string;
  description: string;
  componentName?: string;
  labels?: string[];
}

export interface CreateTicketResult {
  id: string;
  key: string;
  url: string;
}

export async function createTicket(input: CreateTicketInput): Promise<CreateTicketResult | null> {
  if (!isConfigured()) return null;

  const body: any = {
    fields: {
      project: { key: input.projectKey },
      issuetype: { name: input.issueType },
      summary: input.summary,
      description: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: input.description }],
          },
        ],
      },
    },
  };

  if (input.labels && input.labels.length > 0) {
    body.fields.labels = input.labels;
  }

  const url = `${JIRA_BASE_URL}/rest/api/3/issue`;
  const res = await fetch(url, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.text();
    console.error(`Jira create error: ${res.status} ${errBody}`);
    return null;
  }

  const data = (await res.json()) as any;
  return {
    id: data.id,
    key: data.key,
    url: `${JIRA_BASE_URL}/browse/${data.key}`,
  };
}

export { isConfigured };
