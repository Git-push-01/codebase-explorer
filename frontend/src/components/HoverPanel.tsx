import type { Component } from '../types';

const STATUS_DOT: Record<string, string> = {
  healthy: 'bg-green-400',
  warning: 'bg-yellow-400',
  critical: 'bg-red-400',
};

interface Props {
  component: Component;
  position: { x: number; y: number };
}

export default function HoverPanel({ component, position }: Props) {
  const dotClass = STATUS_DOT[component.status] || 'bg-gray-400';

  return (
    <div
      className="cy-tooltip absolute z-50 w-72 bg-gray-900 border border-gray-700 rounded-lg shadow-xl p-4 text-sm pointer-events-none"
      style={{ left: position.x + 20, top: position.y - 10 }}
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <span className={`inline-block w-2.5 h-2.5 rounded-full ${dotClass}`} />
        <span className="font-semibold text-white text-base">{component.name}</span>
        <span className="ml-auto text-xs text-gray-400 uppercase tracking-wide">{component.type}</span>
      </div>

      {/* Repo & owner (git-blame style) */}
      <div className="text-gray-400 text-xs space-y-1 mb-3">
        <div className="flex justify-between">
          <span>Repo</span>
          <span className="text-gray-300 truncate max-w-[180px]">{component.repoUrl.replace('https://github.com/', '')}</span>
        </div>
        <div className="flex justify-between">
          <span>Team</span>
          <span className="text-gray-300">{component.teamOwner}</span>
        </div>
        <div className="flex justify-between">
          <span>Last change</span>
          <span className="text-gray-300">{new Date(component.lastUpdated).toLocaleDateString()}</span>
        </div>
      </div>

      {/* Description */}
      <p className="text-gray-300 text-xs leading-relaxed line-clamp-3 mb-3">{component.description}</p>

      {/* Tech stack badges */}
      <div className="flex flex-wrap gap-1">
        {component.techStack.slice(0, 4).map((t) => (
          <span key={t} className="px-1.5 py-0.5 bg-gray-800 text-gray-300 rounded text-[10px]">{t}</span>
        ))}
        {component.techStack.length > 4 && (
          <span className="px-1.5 py-0.5 text-gray-500 text-[10px]">+{component.techStack.length - 4}</span>
        )}
      </div>

      <div className="mt-3 pt-2 border-t border-gray-800 text-[10px] text-gray-500">
        Click for full details &middot; "Ask a Question" to create a ticket
      </div>
    </div>
  );
}
