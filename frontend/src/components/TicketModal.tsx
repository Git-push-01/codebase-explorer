import { useState, useCallback } from 'react';
import type { Component, TicketType, TicketDraft } from '../types';
import { useJira } from '../hooks/useJira';
import { copyToClipboard } from '../utils/clipboard';

interface Props {
  component: Component;
  onClose: () => void;
}

const TICKET_TYPES: { value: TicketType; label: string; icon: string; hint: string }[] = [
  { value: 'Bug', label: 'Bug', icon: '🐛', hint: 'I found an issue with this component' },
  { value: 'Feature', label: 'Feature', icon: '✨', hint: 'I want to replicate or extend this' },
  { value: 'Spike', label: 'Spike', icon: '🔬', hint: 'I need the team to investigate this' },
];

export default function TicketModal({ component, onClose }: Props) {
  const [ticketType, setTicketType] = useState<TicketType>('Bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [copied, setCopied] = useState(false);
  const [created, setCreated] = useState<{ key: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { creating, createTicket } = useJira();

  const buildDraft = useCallback((): TicketDraft => ({
    type: ticketType,
    title,
    description,
    componentId: component.id,
    componentName: component.name,
    repoUrl: component.repoUrl,
    teamOwner: component.teamOwner,
    techStack: component.techStack,
    dependencies: component.dependencies,
  }), [ticketType, title, description, component]);

  const buildMarkdown = useCallback(() => {
    const draft = buildDraft();
    const lines = [
      `## ${draft.type}: ${draft.title || '(Untitled)'}`,
      '',
      draft.description || '(No description)',
      '',
      '### Context',
      `- **Component:** ${draft.componentName}`,
      `- **Repo:** ${draft.repoUrl}`,
      `- **Team:** ${draft.teamOwner}`,
      `- **Tech Stack:** ${draft.techStack.join(', ')}`,
    ];
    if (draft.dependencies.length > 0) {
      lines.push(`- **Dependencies:** ${draft.dependencies.join(', ')}`);
    }
    return lines.join('\n');
  }, [buildDraft]);

  const handleCopy = useCallback(async () => {
    await copyToClipboard(buildMarkdown());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [buildMarkdown]);

  const handleCreate = useCallback(async () => {
    if (!title.trim()) {
      setError('Please enter a title');
      return;
    }
    setError(null);
    const result = await createTicket(buildDraft());
    if (result.success && result.ticket) {
      setCreated({ key: result.ticket.key, url: result.ticket.url });
    } else {
      setError(result.error || 'Failed to create ticket');
    }
  }, [title, buildDraft, createTicket]);

  const selectedTypeInfo = TICKET_TYPES.find((t) => t.value === ticketType)!;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-lg bg-gray-900 border border-gray-700 rounded-xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
          <div>
            <h2 className="text-base font-bold text-white">Ask a Question</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              About <span className="text-blue-400">{component.name}</span>
            </p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-xl leading-none">&times;</button>
        </div>

        {/* Ticket type selector */}
        <div className="px-6 pt-4 pb-2">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 block">Type</label>
          <div className="grid grid-cols-3 gap-2">
            {TICKET_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTicketType(t.value)}
                className={`flex flex-col items-center gap-1 px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                  ticketType === t.value
                    ? 'border-blue-500 bg-blue-500/10 text-white'
                    : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'
                }`}
              >
                <span className="text-lg">{t.icon}</span>
                <span className="font-medium">{t.label}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-2">{selectedTypeInfo.hint}</p>
        </div>

        {/* Title */}
        <div className="px-6 py-2">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5 block">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`${ticketType} title…`}
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30"
          />
        </div>

        {/* Description */}
        <div className="px-6 py-2">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5 block">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the bug, feature, or spike…"
            rows={4}
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 resize-none"
          />
        </div>

        {/* Context preview */}
        <div className="px-6 py-2">
          <details className="group">
            <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300 transition-colors">
              Auto-attached context ▸
            </summary>
            <div className="mt-2 p-3 bg-gray-800/50 rounded-md text-xs text-gray-400 space-y-1">
              <div><span className="text-gray-500">Component:</span> {component.name}</div>
              <div><span className="text-gray-500">Repo:</span> {component.repoUrl.replace('https://github.com/', '')}</div>
              <div><span className="text-gray-500">Team:</span> {component.teamOwner}</div>
              <div><span className="text-gray-500">Tech:</span> {component.techStack.join(', ')}</div>
              {component.dependencies.length > 0 && (
                <div><span className="text-gray-500">Deps:</span> {component.dependencies.join(', ')}</div>
              )}
            </div>
          </details>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-gray-800 mt-2">
          {created ? (
            <div className="text-center py-2">
              <p className="text-green-400 text-sm font-medium mb-1">Ticket created!</p>
              <a href={created.url} target="_blank" rel="noreferrer" className="text-blue-400 text-sm hover:underline">
                {created.key}
              </a>
              <button
                type="button"
                onClick={onClose}
                className="block mx-auto mt-3 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white text-sm rounded-lg transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              {error && <p className="text-red-400 text-xs mb-2">{error}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white text-sm rounded-lg transition-colors"
                >
                  {copied ? '✓ Copied!' : 'Copy to Clipboard'}
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={creating || !title.trim()}
                  className={`px-4 py-2 text-white text-sm rounded-lg transition-colors ${
                    creating || !title.trim()
                      ? 'bg-blue-600/50 text-white/50 cursor-not-allowed'
                      : 'bg-blue-600 hover:bg-blue-500'
                  }`}
                >
                  {creating ? 'Creating…' : 'Create Ticket'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
