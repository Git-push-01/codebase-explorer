import { useState, useCallback } from 'react';

interface Props {
  teams: string[];
  types: string[];
  statuses: string[];
  onSearch: (query: string, team: string, status: string, type: string) => void;
  onClear: () => void;
}

export default function SearchFilter({ teams, types, statuses, onSearch, onClear }: Props) {
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');

  const hasFilters = query || team || status || type;

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      onSearch(query, team, status, type);
    },
    [query, team, status, type, onSearch],
  );

  const handleClear = useCallback(() => {
    setQuery('');
    setTeam('');
    setStatus('');
    setType('');
    onClear();
  }, [onClear]);

  // Trigger search on filter change
  const updateAndSearch = useCallback(
    (setter: (v: string) => void, value: string) => {
      setter(value);
      // Use setTimeout to let state update before searching
      setTimeout(() => onSearch(
        query,
        setter === setTeam ? value : team,
        setter === setStatus ? value : status,
        setter === setType ? value : type,
      ), 0);
    },
    [query, team, status, type, onSearch],
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-3 px-5 py-2.5 border-b border-gray-800 bg-gray-900/50"
    >
      {/* Search input */}
      <div className="relative flex-1 max-w-sm">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 text-sm">⌕</span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          placeholder="Search components…"
          className="w-full pl-8 pr-3 py-1.5 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30"
        />
      </div>

      {/* Team filter */}
      <select
        value={team}
        onChange={(e) => updateAndSearch(setTeam, e.target.value)}
        className="px-2.5 py-1.5 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-300 focus:outline-none focus:border-blue-500 appearance-none cursor-pointer"
      >
        <option value="">All teams</option>
        {teams.map((t) => (
          <option key={t} value={t}>{t}</option>
        ))}
      </select>

      {/* Type filter */}
      <select
        value={type}
        onChange={(e) => updateAndSearch(setType, e.target.value)}
        className="px-2.5 py-1.5 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-300 focus:outline-none focus:border-blue-500 appearance-none cursor-pointer"
      >
        <option value="">All types</option>
        {types.map((t) => (
          <option key={t} value={t} className="capitalize">{t}</option>
        ))}
      </select>

      {/* Status filter */}
      <select
        value={status}
        onChange={(e) => updateAndSearch(setStatus, e.target.value)}
        className="px-2.5 py-1.5 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-300 focus:outline-none focus:border-blue-500 appearance-none cursor-pointer"
      >
        <option value="">All statuses</option>
        {statuses.map((s) => (
          <option key={s} value={s} className="capitalize">{s}</option>
        ))}
      </select>

      {/* Search button */}
      <button
        type="submit"
        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-md transition-colors"
      >
        Search
      </button>

      {/* Clear button */}
      {hasFilters && (
        <button
          type="button"
          onClick={handleClear}
          className="px-2.5 py-1.5 text-gray-400 hover:text-white text-sm transition-colors"
        >
          Clear
        </button>
      )}
    </form>
  );
}
