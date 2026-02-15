import { Router, Request, Response } from 'express';
import { getTicketsForComponent, getAllTickets } from '../services/componentService';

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
    const tickets = getTicketsForComponent(req.params.componentId);
    res.json({ success: true, data: tickets });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
