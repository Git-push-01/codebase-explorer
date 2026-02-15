import { useState, useEffect, useCallback } from 'react';
import type { Component, ComponentEdge, ComponentDetails, ApiResponse } from '../types';

const API = '/api/components';

export function useComponentData() {
  const [components, setComponents] = useState<Component[]>([]);
  const [edges, setEdges] = useState<ComponentEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [compRes, edgeRes] = await Promise.all([
        fetch(API).then((r) => r.json() as Promise<ApiResponse<Component[]>>),
        fetch(`${API}/edges`).then((r) => r.json() as Promise<ApiResponse<ComponentEdge[]>>),
      ]);
      if (compRes.success && compRes.data) setComponents(compRes.data);
      else throw new Error(compRes.error || 'Failed to fetch components');
      if (edgeRes.success && edgeRes.data) setEdges(edgeRes.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const getDetails = useCallback(async (id: string): Promise<ComponentDetails | null> => {
    try {
      const res = await fetch(`${API}/${id}`);
      const json = (await res.json()) as ApiResponse<ComponentDetails>;
      return json.success && json.data ? json.data : null;
    } catch {
      return null;
    }
  }, []);

  const searchComponents = useCallback(async (query: string): Promise<Component[]> => {
    try {
      const res = await fetch(`${API}?search=${encodeURIComponent(query)}`);
      const json = (await res.json()) as ApiResponse<Component[]>;
      return json.success && json.data ? json.data : [];
    } catch {
      return [];
    }
  }, []);

  const filterByTeam = useCallback(async (team: string): Promise<Component[]> => {
    try {
      const res = await fetch(`${API}?team=${encodeURIComponent(team)}`);
      const json = (await res.json()) as ApiResponse<Component[]>;
      return json.success && json.data ? json.data : [];
    } catch {
      return [];
    }
  }, []);

  return { components, edges, loading, error, refresh: fetchAll, getDetails, searchComponents, filterByTeam };
}
