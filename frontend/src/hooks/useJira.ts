import { useState, useCallback } from 'react';
import type { JiraTicket, ApiResponse } from '../types';

export function useJira() {
  const [tickets, setTickets] = useState<JiraTicket[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchTickets = useCallback(async (componentId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/jira/tickets/${componentId}`);
      const json = (await res.json()) as ApiResponse<JiraTicket[]>;
      if (json.success && json.data) setTickets(json.data);
      else setTickets([]);
    } catch {
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  return { tickets, loading, fetchTickets };
}
