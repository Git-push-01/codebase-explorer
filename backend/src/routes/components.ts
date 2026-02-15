import { Router, Request, Response } from 'express';
import {
  getAllComponents,
  getComponentDetails,
  getAllEdges,
  getEdgesForComponent,
  searchComponents,
  getComponentsByTeam,
  getComponentsByStatus,
  getComponentsByType,
  getDependentsOf,
  getDependenciesOf,
  getAllTeams,
} from '../services/componentService';

const router = Router();

// GET /api/components — list all (with optional filters)
router.get('/', (req: Request, res: Response) => {
  try {
    const { search, team, status, type } = req.query;

    let results;
    if (search) {
      results = searchComponents(String(search));
    } else if (team) {
      results = getComponentsByTeam(String(team));
    } else if (status) {
      results = getComponentsByStatus(String(status));
    } else if (type) {
      results = getComponentsByType(String(type));
    } else {
      results = getAllComponents();
    }

    res.json({ success: true, data: results });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/edges — all edges
router.get('/edges', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getAllEdges() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/teams — all teams
router.get('/teams', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getAllTeams() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/:id — single component with full details
router.get('/:id', (req: Request, res: Response) => {
  try {
    const details = getComponentDetails(req.params.id);
    if (!details) {
      res.status(404).json({ success: false, error: 'Component not found' });
      return;
    }
    res.json({ success: true, data: details });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/:id/edges — edges for a single component
router.get('/:id/edges', (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getEdgesForComponent(req.params.id) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/:id/dependents — what depends on this component
router.get('/:id/dependents', (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getDependentsOf(req.params.id) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/:id/dependencies — what this component depends on
router.get('/:id/dependencies', (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getDependenciesOf(req.params.id) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
