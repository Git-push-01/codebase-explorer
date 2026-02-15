import { useState, useMemo, useCallback } from 'react';
import Visualizer from './components/Visualizer';
import DetailsSidebar from './components/DetailsSidebar';
import HoverPanel from './components/HoverPanel';
import SearchFilter from './components/SearchFilter';
import TicketModal from './components/TicketModal';
import { useComponentData } from './hooks/useComponentData';
import type { Component, TicketType } from './types';

export default function App() {
  const { components, edges, loading, error, refresh, searchComponents } = useComponentData();

  // Selection & hover state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  // Search / filter
  const [filteredComponents, setFilteredComponents] = useState<Component[] | null>(null);

  // Ticket creation modal
  const [ticketModalOpen, setTicketModalOpen] = useState(false);

  // Currently hovered component (for HoverPanel)
  const activeComponents = filteredComponents ?? components;

  const hoveredComponent = useMemo(
    () => (hoveredId ? activeComponents.find((c) => c.id === hoveredId) ?? null : null),
    [hoveredId, activeComponents],
  );

  // Highlight neighbours of selected node
  const highlightIds = useMemo(() => {
    if (!selectedId) return undefined;
    const ids = new Set<string>([selectedId]);
    edges.forEach((e) => {
      if (e.source === selectedId) ids.add(e.target);
      if (e.target === selectedId) ids.add(e.source);
    });
    return ids;
  }, [selectedId, edges]);

  // Handle search/filter changes
  const handleSearch = useCallback(
    async (query: string, team: string, status: string, type: string) => {
      if (!query && !team && !status && !type) {
        setFilteredComponents(null);
        return;
      }
      // Build query params
      const params = new URLSearchParams();
      if (query) params.set('search', query);
      if (team) params.set('team', team);
      if (status) params.set('status', status);
      if (type) params.set('type', type);

      try {
        const res = await fetch(`/api/components?${params.toString()}`);
        const json = await res.json();
        if (json.success && json.data) setFilteredComponents(json.data);
      } catch {
        setFilteredComponents(null);
      }
    },
    [],
  );

  const handleClearFilters = useCallback(() => {
    setFilteredComponents(null);
  }, []);

  // Hover handler
  const handleHover = useCallback((id: string | null, pos: { x: number; y: number } | null) => {
    setHoveredId(id);
    setHoverPos(pos);
  }, []);

  // Teams / types / statuses for filter dropdowns
  const teams = useMemo(() => [...new Set(components.map((c) => c.teamOwner))].sort(), [components]);
  const types = useMemo(() => [...new Set(components.map((c) => c.type))].sort(), [components]);
  const statuses = useMemo(() => [...new Set(components.map((c) => c.status))].sort(), [components]);

  const selectedComponent = useMemo(
    () => (selectedId ? activeComponents.find((c) => c.id === selectedId) ?? null : null),
    [selectedId, activeComponents],
  );

  // ── Loading / Error states ──────────────────
  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-950">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400 text-sm">Loading codebase architecture…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-950">
        <div className="text-center max-w-md">
          <p className="text-red-400 text-lg font-semibold mb-2">Failed to load data</p>
          <p className="text-gray-400 text-sm mb-4">{error}</p>
          <button onClick={refresh} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-950 overflow-hidden">
      {/* Top bar */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-gray-800 bg-gray-900/80 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="text-lg">🔍</span>
          <h1 className="text-base font-bold text-white tracking-tight">Codebase Explorer</h1>
          <span className="text-xs text-gray-500 ml-1">{activeComponents.length} components</span>
        </div>
        <button
          onClick={refresh}
          className="text-xs text-gray-400 hover:text-white border border-gray-700 hover:border-gray-500 px-3 py-1.5 rounded-md transition-colors"
        >
          ↻ Refresh
        </button>
      </header>

      {/* Search + Filter bar */}
      <SearchFilter
        teams={teams}
        types={types}
        statuses={statuses}
        onSearch={handleSearch}
        onClear={handleClearFilters}
      />

      {/* Main content */}
      <div className="flex flex-1 min-h-0 relative">
        {/* Graph */}
        <div className="flex-1 relative">
          <Visualizer
            components={activeComponents}
            edges={edges}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onHover={handleHover}
            highlightIds={highlightIds}
          />

          {/* Hover tooltip */}
          {hoveredComponent && hoverPos && (
            <HoverPanel component={hoveredComponent} position={hoverPos} />
          )}
        </div>

        {/* Details sidebar */}
        {selectedId && (
          <DetailsSidebar
            componentId={selectedId}
            onClose={() => setSelectedId(null)}
            onCreateTicket={() => setTicketModalOpen(true)}
          />
        )}
      </div>

      {/* Ticket creation modal */}
      {ticketModalOpen && selectedComponent && (
        <TicketModal
          component={selectedComponent}
          onClose={() => setTicketModalOpen(false)}
        />
      )}
    </div>
  );
}
