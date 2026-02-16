import { Octokit } from '@octokit/rest';

let octokit: Octokit | null = null;

function getOctokit(): Octokit {
  if (!octokit) {
    const token = process.env.GITHUB_TOKEN;
    octokit = new Octokit(token ? { auth: token } : {});
  }
  return octokit;
}

export interface GitHubRepoInfo {
  name: string;
  fullName: string;
  description: string;
  defaultBranch: string;
  language: string;
  stars: number;
  forks: number;
  openIssues: number;
  updatedAt: string;
  htmlUrl: string;
}

export interface GitHubCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface CodeOwnerEntry {
  pattern: string;
  owners: string[];
}

export async function getRepoInfo(owner: string, repo: string): Promise<GitHubRepoInfo> {
  const client = getOctokit();
  const { data } = await client.rest.repos.get({ owner, repo });
  return {
    name: data.name,
    fullName: data.full_name,
    description: data.description || '',
    defaultBranch: data.default_branch,
    language: data.language || 'Unknown',
    stars: data.stargazers_count,
    forks: data.forks_count,
    openIssues: data.open_issues_count,
    updatedAt: data.updated_at || '',
    htmlUrl: data.html_url,
  };
}

export async function getRecentCommits(owner: string, repo: string, count = 10): Promise<GitHubCommit[]> {
  const client = getOctokit();
  const { data } = await client.rest.repos.listCommits({
    owner,
    repo,
    per_page: count,
  });
  return data.map((c: any) => ({
    sha: c.sha.substring(0, 7),
    message: c.commit.message.split('\n')[0],
    author: c.commit.author?.name || 'Unknown',
    date: c.commit.author?.date || '',
    url: c.html_url,
  }));
}

export async function getCodeOwners(owner: string, repo: string): Promise<CodeOwnerEntry[]> {
  const client = getOctokit();
  const paths = ['CODEOWNERS', '.github/CODEOWNERS', 'docs/CODEOWNERS'];

  for (const path of paths) {
    try {
      const { data } = await client.rest.repos.getContent({ owner, repo, path });
      if ('content' in data) {
        const content = Buffer.from(data.content, 'base64').toString('utf-8');
        return parseCodeOwners(content);
      }
    } catch {
      // try next path
    }
  }
  return [];
}

function parseCodeOwners(content: string): CodeOwnerEntry[] {
  return content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const parts = line.split(/\s+/);
      return {
        pattern: parts[0],
        owners: parts.slice(1),
      };
    });
}

export async function getRepoTree(owner: string, repo: string): Promise<string[]> {
  const client = getOctokit();
  try {
    // Get the default branch dynamically instead of assuming 'main'
    const { data: repoData } = await client.rest.repos.get({ owner, repo });
    const defaultBranch = repoData.default_branch;
    const { data: refData } = await client.rest.git.getRef({ owner, repo, ref: `heads/${defaultBranch}` });
    const sha = refData.object.sha;
    const { data: treeData } = await client.rest.git.getTree({ owner, repo, tree_sha: sha, recursive: 'true' });
    return treeData.tree
      .filter((item: any) => item.type === 'blob')
      .map((item: any) => item.path!)
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Mock GitHub data for demo (used when no token is set)
export function getMockRepoInfo(repoUrl: string): GitHubRepoInfo {
  const parts = repoUrl.replace('https://github.com/', '').split('/');
  return {
    name: parts[1] || 'unknown',
    fullName: parts.join('/'),
    description: 'Mock repository data — set GITHUB_TOKEN for live data',
    defaultBranch: 'main',
    language: 'TypeScript',
    stars: 42,
    forks: 8,
    openIssues: 3,
    updatedAt: new Date().toISOString(),
    htmlUrl: repoUrl,
  };
}

// ── File content retrieval ───────────────────────────────────────────

export interface FileContent {
  path: string;
  content: string;
  size: number;
  sha: string;
  htmlUrl: string;
}

export async function getFileContent(owner: string, repo: string, filePath: string, ref?: string): Promise<FileContent | null> {
  const client = getOctokit();
  try {
    const params: any = { owner, repo, path: filePath };
    if (ref) params.ref = ref;
    const { data } = await client.rest.repos.getContent(params);
    if ('content' in data && data.type === 'file') {
      return {
        path: data.path,
        content: Buffer.from(data.content, 'base64').toString('utf-8'),
        size: data.size,
        sha: data.sha.substring(0, 7),
        htmlUrl: data.html_url || '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

// ── Code search (search for a string/component name in a repo) ───────

export interface CodeSearchResult {
  path: string;
  htmlUrl: string;
  matches: Array<{
    lineNumber: number;
    line: string;
  }>;
}

export async function searchCodeInRepo(
  owner: string,
  repo: string,
  query: string
): Promise<CodeSearchResult[]> {
  const client = getOctokit();
  try {
    const { data } = await client.rest.search.code({
      q: `${query} repo:${owner}/${repo}`,
      per_page: 10,
    });
    const results: CodeSearchResult[] = [];
    for (const item of data.items) {
      // Fetch file content to extract matching lines
      const file = await getFileContent(owner, repo, item.path);
      const matches: Array<{ lineNumber: number; line: string }> = [];
      if (file) {
        const lines = file.content.split('\n');
        const lowerQuery = query.toLowerCase();
        lines.forEach((line, i) => {
          if (line.toLowerCase().includes(lowerQuery)) {
            matches.push({ lineNumber: i + 1, line: line.trimEnd() });
          }
        });
      }
      results.push({
        path: item.path,
        htmlUrl: item.html_url,
        matches: matches.slice(0, 10), // limit to 10 matches per file
      });
    }
    return results;
  } catch {
    return [];
  }
}

// ── Find files by name pattern (for mapping component names to files) ──

export async function findFilesByName(
  owner: string,
  repo: string,
  filename: string
): Promise<string[]> {
  const tree = await getRepoTree(owner, repo);
  const lower = filename.toLowerCase();
  return tree.filter(p => {
    const basename = p.split('/').pop()?.toLowerCase() || '';
    return basename.includes(lower);
  });
}
