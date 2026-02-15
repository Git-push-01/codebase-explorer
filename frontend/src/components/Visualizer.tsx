import { useRef, useEffect, useCallback } from 'react';
import cytoscape, { Core, EventObject } from 'cytoscape';
import type { Component, ComponentEdge } from '../types';

// ── Color / shape maps ──────────────────────────────────────────────
const TYPE_COLORS: Record<string, string> = {
  service: '#3b82f6',
  frontend: '#8b5cf6',
  api: '#06b6d4',
  library: '#f59e0b',
  database: '#10b981',
  infra: '#6b7280',
};

const STATUS_BORDER: Record<string, string> = {
  healthy: '#22c55e',
  warning: '#eab308',
  critical: '#ef4444',
};

interface Props {
  components: Component[];
  edges: ComponentEdge[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null, position: { x: number; y: number } | null) => void;
  highlightIds?: Set<string>;
}

export default function Visualizer({ components, edges, selectedId, onSelect, onHover, highlightIds }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);

  // Build cytoscape elements
  const buildElements = useCallback(() => {
    const nodes = components.map((c) => ({
      data: {
        id: c.id,
        label: c.name,
        type: c.type,
        status: c.status,
        teamOwner: c.teamOwner,
        techStack: c.techStack.join(', '),
      },
    }));
    const edgeEls = edges.map((e, i) => ({
      data: {
        id: `e-${i}`,
        source: e.source,
        target: e.target,
        relationship: e.relationship,
      },
    }));
    return [...nodes, ...edgeEls];
  }, [components, edges]);

  // Init cytoscape
  useEffect(() => {
    if (!containerRef.current || components.length === 0) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements: buildElements(),
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'bottom',
            'text-margin-y': 8,
            color: '#e5e7eb',
            'font-size': '11px',
            'font-weight': 600,
            'text-outline-width': 2,
            'text-outline-color': '#111827',
            width: 56,
            height: 56,
            'background-color': (ele: any) => TYPE_COLORS[ele.data('type')] || '#6b7280',
            'border-width': 3,
            'border-color': (ele: any) => STATUS_BORDER[ele.data('status')] || '#6b7280',
            shape: 'round-rectangle',
            'corner-radius': 10,
          } as any,
        },
        {
          selector: 'node:selected',
          style: {
            'border-width': 4,
            'border-color': '#ffffff',
            'overlay-color': '#3b82f6',
            'overlay-padding': 6,
            'overlay-opacity': 0.15,
          },
        },
        {
          selector: 'node.dimmed',
          style: { opacity: 0.25 },
        },
        {
          selector: 'node.highlighted',
          style: { opacity: 1 },
        },
        {
          selector: 'edge',
          style: {
            width: 1.5,
            'line-color': '#374151',
            'target-arrow-color': '#374151',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            'arrow-scale': 0.8,
          },
        },
        {
          selector: 'edge.highlighted',
          style: {
            'line-color': '#60a5fa',
            'target-arrow-color': '#60a5fa',
            width: 2.5,
            opacity: 1,
          },
        },
        {
          selector: 'edge.dimmed',
          style: { opacity: 0.12 },
        },
      ],
      layout: {
        name: 'cose',
        animate: true,
        animationDuration: 600,
        nodeRepulsion: () => 8000,
        idealEdgeLength: () => 140,
        gravity: 0.4,
        padding: 50,
      } as any,
      minZoom: 0.3,
      maxZoom: 3,
      wheelSensitivity: 0.3,
    });

    cyRef.current = cy;

    // Events
    cy.on('tap', 'node', (evt: EventObject) => {
      onSelect(evt.target.id());
    });
    cy.on('tap', (evt: EventObject) => {
      if (evt.target === cy) onSelect(null);
    });
    cy.on('mouseover', 'node', (evt: EventObject) => {
      const pos = evt.target.renderedPosition();
      onHover(evt.target.id(), { x: pos.x, y: pos.y });
    });
    cy.on('mouseout', 'node', () => {
      onHover(null, null);
    });

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [components, edges]);

  // Highlight neighbours when a node is selected
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.elements().removeClass('dimmed highlighted');

    if (highlightIds && highlightIds.size > 0) {
      cy.elements().addClass('dimmed');
      highlightIds.forEach((id) => {
        const el = cy.getElementById(id);
        el.removeClass('dimmed').addClass('highlighted');
        el.connectedEdges().removeClass('dimmed').addClass('highlighted');
      });
    }
  }, [highlightIds, selectedId]);

  return (
    <div ref={containerRef} id="cy" className="w-full h-full bg-gray-950 rounded-lg" />
  );
}
