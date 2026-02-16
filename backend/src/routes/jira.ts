import { Router, Request, Response } from 'express';
import { getTicketsForComponent, getAllTickets, insertTicket } from '../services/componentService';
import { createTicket, isConfigured } from '../services/jiraService';

const router = Router();

// GET /api/jira/tickets — all tickets
router.get('/tickets', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getAllTickets() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/jira/tickets/:componentId — tickets for a specific component
router.get('/tickets/:componentId', (req: Request, res: Response) => {
  try {
    const tickets = getTicketsForComponent(String(req.params.componentId));
    res.json({ success: true, data: tickets });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/jira/tickets — create a ticket
router.post('/tickets', async (req: Request, res: Response) => {
  try {
    const { type, title, description, componentId, componentName, repoUrl, teamOwner, techStack, dependencies } = req.body;

    if (!title || !componentId) {
      res.status(400).json({ success: false, error: 'title and componentId are required' });
      return;
    }

    // Map ticket type to Jira issue type
    const issueTypeMap: Record<string, string> = { Bug: 'Bug', Feature: 'Story', Spike: 'Task' };
    const issueType = issueTypeMap[type] || 'Task';

    // Build full description with context
    const fullDescription = [
      description || '',
      '',
      '---',
      `Component: ${componentName || componentId}`,
      `Repo: ${repoUrl || 'N/A'}`,
      `Team: ${teamOwner || 'N/A'}`,
      `Tech Stack: ${(techStack || []).join(', ') || 'N/A'}`,
      `Dependencies: ${(dependencies || []).join(', ') || 'None'}`,
    ].join('\n');

    let ticketKey = `LOCAL-${Date.now()}`;
    let ticketUrl = '';
    let createdVia = 'local';

    // Try live Jira first
    if (isConfigured()) {
      const jiraResult = await createTicket({
        projectKey: process.env.JIRA_PROJECT_KEY || 'CE',
        issueType,
        summary: title,
        description: fullDescription,
        componentName,
        labels: [componentId, type.toLowerCase()],
      });

      if (jiraResult) {
        ticketKey = jiraResult.key;
        ticketUrl = jiraResult.url;
        createdVia = 'jira';
      }
    }

    if (!ticketUrl) {
      ticketUrl = `#ticket-${ticketKey}`;
    }

    // Always store locally so it shows in the sidebar immediately
    const localTicket = insertTicket({
      key: ticketKey,
      summary: title,
      status: 'To Do',
      priority: type === 'Bug' ? 'High' : 'Medium',
      url: ticketUrl,
      componentId,
    });

    res.status(201).json({
      success: true,
      data: { ...localTicket, createdVia },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
