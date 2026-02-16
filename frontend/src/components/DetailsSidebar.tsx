import { useEffect, useState } from 'react';
import type { ComponentDetails, JiraTicket, RepoInfo, GitHubCommit } from '../types';
import { formatDate, timeAgo } from '../utils/formatDate';

interface Props {
  componentId: string;
  onClose: () => void;
  onCreateTicket: () => void;
}

export default function DetailsSidebar({ componentId, onClose, onCreateTicket }: Props) {
  const [details, setDetails] = useState<ComponentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [repoInfo, setRepoInfo] = useState<RepoInfo | null>(null);
  const [commits, setCommits] = useState<GitHubCommit[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/components/${componentId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json.success) {
          setDetails(json.data);
          // Fetch GitHub repo info from the component's repoUrl
          const repoUrl: string = json.data.repoUrl || '';
          const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
          if (match) {
            const [, owner, repo] = match;
            fetch(`/api/github/repos/${owner}/${repo}`)
              .then((r) => r.json())
              .then((ghJson) => {
                if (!cancelled && ghJson.success) {
                  setRepoInfo(ghJson.data.repo);
                  setCommits(ghJson.data.commits || []);
                }
              })
              .catch(() => {});
          }
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [componentId]);

  if (loading) {
    return (
      <aside className="w-96 bg-gray-900 border-l border-gray-800 p-6 overflow-y-auto animate-pulse">
        <div className="h-6 bg-gray-800 rounded w-2/3 mb-4" />
        <div className="h-4 bg-gray-800 rounded w-full mb-2" />
        <div className="h-4 bg-gray-800 rounded w-5/6 mb-2" />
        <div className="h-4 bg-gray-800 rounded w-4/6" />
      </aside>
    );
  }

  if (!details) {
    return (
      <aside className="w-96 bg-gray-900 border-l border-gray-800 p-6">
        <p className="text-gray-400">Component not found.</p>
        <button onClick={onClose} className="mt-4 text-sm text-blue-400 hover:underline">Close</button>
      </aside>
    );
  }

  const statusColor = { healthy: 'text-green-400', warning: 'text-yellow-400', critical: 'text-red-400' }[details.status];

  return (
    <aside className="w-96 bg-gray-900 border-l border-gray-800 overflow-y-auto flex flex-col">
      {/* Header */}
      <div className="p-5 border-b border-gray-800">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">{details.name}</h2>
            <span className="text-xs text-gray-400 uppercase tracking-wide">{details.type}</span>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-xl leading-none">&times;</button>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <span className={`text-xs font-medium ${statusColor}`}>{details.status.toUpperCase()}</span>
          <span className="text-xs text-gray-500">· Updated {formatDate(details.lastUpdated)}</span>
        </div>
      </div>

      {/* Description */}
      <div className="p-5 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Description</h3>
        <p className="text-sm text-gray-300 leading-relaxed">{details.description}</p>
      </div>

      {/* Repo & Team */}
      <div className="p-5 border-b border-gray-800 space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Repository</h3>
          <a href={details.repoUrl} target="_blank" rel="noreferrer" className="text-sm text-blue-400 hover:underline break-all">
            {details.repoUrl.replace('https://github.com/', '')}
          </a>
          <p className="text-xs text-gray-500 mt-0.5">{details.filePath}</p>
        </div>
        <div>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Team Owner</h3>
          <p className="text-sm text-white">{details.teamInfo.name}</p>
          <p className="text-xs text-gray-400">Lead: {details.teamInfo.lead}</p>
          {details.teamInfo.slackChannel && (
            <p className="text-xs text-gray-500">{details.teamInfo.slackChannel}</p>
          )}
        </div>
      </div>

      {/* Tech Stack */}
      <div className="p-5 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Tech Stack</h3>
        <div className="flex flex-wrap gap-1.5">
          {details.techStack.map((t) => (
            <span key={t} className="px-2 py-1 bg-gray-800 text-gray-300 rounded text-xs">{t}</span>
          ))}
        </div>
      </div>

      {/* GitHub Repo Info */}
      {repoInfo && (
        <div className="p-5 border-b border-gray-800">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Repository Info</h3>
          <div className="grid grid-cols-3 gap-2 text-center mb-3">
            <div className="bg-gray-800 rounded p-2">
              <p className="text-white text-sm font-medium">{repoInfo.stars}</p>
              <p className="text-[10px] text-gray-500">Stars</p>
            </div>
            <div className="bg-gray-800 rounded p-2">
              <p className="text-white text-sm font-medium">{repoInfo.forks}</p>
              <p className="text-[10px] text-gray-500">Forks</p>
            </div>
            <div className="bg-gray-800 rounded p-2">
              <p className="text-white text-sm font-medium">{repoInfo.openIssues}</p>
              <p className="text-[10px] text-gray-500">Issues</p>
            </div>
          </div>
          <div className="text-xs text-gray-400 space-y-1">
            <div className="flex justify-between">
              <span>Language</span>
              <span className="text-gray-300">{repoInfo.language}</span>
            </div>
            <div className="flex justify-between">
              <span>Branch</span>
              <span className="text-gray-300">{repoInfo.defaultBranch}</span>
            </div>
          </div>
        </div>
      )}

      {/* Recent Commits */}
      {commits.length > 0 && (
        <div className="p-5 border-b border-gray-800">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Recent Commits</h3>
          <ul className="space-y-2">
            {commits.slice(0, 5).map((c) => (
              <li key={c.sha} className="text-xs">
                <a href={c.url} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline font-mono">
                  {c.sha}
                </a>
                <p className="text-gray-300 mt-0.5 line-clamp-1">{c.message}</p>
                <p className="text-gray-500 text-[10px]">{c.author} · {timeAgo(c.date)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Dependencies */}
      {details.dependencies.length > 0 && (
        <div className="p-5 border-b border-gray-800">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Dependencies</h3>
          <ul className="space-y-1">
            {details.dependencies.map((d) => (
              <li key={d} className="text-sm text-gray-300">→ {d}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Jira Tickets */}
      <div className="p-5 border-b border-gray-800">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Jira Tickets</h3>
          <span className="text-xs text-gray-500">{details.jiraTickets.length}</span>
        </div>
        {details.jiraTickets.length === 0 ? (
          <p className="text-sm text-gray-500">No linked tickets</p>
        ) : (
          <ul className="space-y-2">
            {details.jiraTickets.map((t: JiraTicket) => (
              <li key={t.id} className="bg-gray-800 rounded p-2.5">
                <a href={t.url} target="_blank" rel="noreferrer" className="text-sm text-blue-400 hover:underline font-medium">
                  {t.key}
                </a>
                <p className="text-xs text-gray-300 mt-0.5">{t.summary}</p>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-gray-500">
                  <span className={priorityColor(t.priority)}>{t.priority}</span>
                  <span>· {t.status}</span>
                  <span>· {t.assignee}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Ask a Question (ticket creation) */}
      <div className="p-5 mt-auto">
        <button
          onClick={onCreateTicket}
          className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
        >
          Ask a Question
        </button>
        <p className="text-[10px] text-gray-500 text-center mt-1.5">Create a Bug, Feature, or Spike ticket</p>
      </div>
    </aside>
  );
}

function priorityColor(priority: string): string {
  switch (priority.toLowerCase()) {
    case 'critical': return 'text-red-400';
    case 'high': return 'text-orange-400';
    case 'medium': return 'text-yellow-400';
    case 'low': return 'text-green-400';
    default: return 'text-gray-400';
  }
}
