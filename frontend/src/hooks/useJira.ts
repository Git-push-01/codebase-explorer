import { useState, useCallback } from 'react';
import type { JiraTicket, TicketDraft, ApiResponse } from '../types';

export function useJira() {
  const [tickets, setTickets] = useState<JiraTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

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

  const createTicket = useCallback(async (draft: TicketDraft): Promise<{ success: boolean; ticket?: JiraTicket; error?: string }> => {
    setCreating(true);
    try {
      const res = await fetch('/api/jira/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const json = await res.json();
      if (json.success && json.data) {
        return { success: true, ticket: json.data };
      }
      return { success: false, error: json.error || 'Failed to create ticket' };
    } catch (err: any) {
      return { success: false, error: err.message };
    } finally {
      setCreating(false);
    }
  }, []);

  return { tickets, loading, creating, fetchTickets, createTicket };
}
