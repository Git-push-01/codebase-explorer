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
  insertComponent,
  insertEdge,
} from '../services/componentService';
import { getRepoInfo, getRepoTree, getCodeOwners, getMockRepoInfo } from '../services/githubService';
import type { Component } from '../models/types';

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
    const details = getComponentDetails(String(req.params.id));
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
    res.json({ success: true, data: getEdgesForComponent(String(req.params.id)) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/:id/dependents — what depends on this component
router.get('/:id/dependents', (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getDependentsOf(String(req.params.id)) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/components/:id/dependencies — what this component depends on
router.get('/:id/dependencies', (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: getDependenciesOf(String(req.params.id)) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/components/discover — auto-discover components from a GitHub repo
router.post('/discover', async (req: Request, res: Response) => {
  try {
    const { owner, repo } = req.body;
    if (!owner || !repo) {
      res.status(400).json({ success: false, error: 'owner and repo are required' });
      return;
    }

    // Fetch repo tree
    const tree = await getRepoTree(owner, repo);
    if (tree.length === 0) {
      res.status(404).json({ success: false, error: 'Could not fetch repo tree — check GITHUB_TOKEN and repo name' });
      return;
    }

    // Fetch repo info for metadata
    let repoInfo;
    try {
      repoInfo = await getRepoInfo(owner, repo);
    } catch {
      repoInfo = getMockRepoInfo(`https://github.com/${owner}/${repo}`);
    }

    // Fetch CODEOWNERS for team mapping
    let codeowners: { pattern: string; owners: string[] }[] = [];
    try {
      codeowners = await getCodeOwners(owner, repo);
    } catch {
      // no CODEOWNERS — ok
    }

    // Discover components by convention
    const discovered: Component[] = [];
    const patterns = [
      { regex: /^(apps|services|packages|libs|modules)\/([^/]+)\//i, typeGuess: 'service' as const },
      { regex: /^(src\/components|components)\/([^/]+)\//i, typeGuess: 'frontend' as const },
      { regex: /^(api|routes|endpoints)\/([^/]+)\//i, typeGuess: 'api' as const },
      { regex: /^(infrastructure|infra|deploy|terraform)\/([^/]+)\//i, typeGuess: 'infra' as const },
    ];

    const seen = new Set<string>();

    for (const filePath of tree) {
      for (const { regex, typeGuess } of patterns) {
        const match = filePath.match(regex);
        if (match) {
          const componentName = match[2];
          const componentId = `${repo}-${componentName}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
          if (seen.has(componentId)) break;
          seen.add(componentId);

          // Try to infer tech stack from files
          const techStack = inferTechStack(tree.filter((f) => f.startsWith(match[0])));

          // Find team owner from CODEOWNERS
          const teamOwner = findOwner(filePath, codeowners) || `${owner}`;

          discovered.push({
            id: componentId,
            name: componentName,
            type: typeGuess,
            description: `Auto-discovered from ${owner}/${repo}/${match[1]}/${componentName}`,
            repoUrl: `https://github.com/${owner}/${repo}`,
            filePath: `${match[1]}/${componentName}/`,
            techStack,
            teamOwner,
            status: 'healthy',
            lastUpdated: repoInfo.updatedAt || new Date().toISOString(),
            dependencies: [],
          });
          break;
        }
      }
    }

    // If no pattern matched, create one component for the whole repo
    if (discovered.length === 0) {
      const techStack = inferTechStack(tree);
      const teamOwner = codeowners.length > 0 ? codeowners[0].owners[0]?.replace('@', '') : owner;
      discovered.push({
        id: repo.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        name: repo,
        type: 'service',
        description: repoInfo.description || `Repository ${owner}/${repo}`,
        repoUrl: `https://github.com/${owner}/${repo}`,
        filePath: '/',
        techStack,
        teamOwner,
        status: 'healthy',
        lastUpdated: repoInfo.updatedAt || new Date().toISOString(),
        dependencies: [],
      });
    }

    // Insert into DB
    for (const comp of discovered) {
      insertComponent(comp);
    }

    res.json({
      success: true,
      data: {
        discovered: discovered.length,
        components: discovered,
        repoInfo: {
          name: repoInfo.name,
          fullName: repoInfo.fullName,
          language: repoInfo.language,
          defaultBranch: repoInfo.defaultBranch,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

function inferTechStack(files: string[]): string[] {
  const stack: Set<string> = new Set();
  for (const f of files) {
    if (f.endsWith('.ts') || f.endsWith('.tsx')) stack.add('TypeScript');
    if (f.endsWith('.js') || f.endsWith('.jsx')) stack.add('JavaScript');
    if (f.endsWith('.py')) stack.add('Python');
    if (f.endsWith('.go')) stack.add('Go');
    if (f.endsWith('.rs')) stack.add('Rust');
    if (f.endsWith('.java')) stack.add('Java');
    if (f.endsWith('.rb')) stack.add('Ruby');
    if (f.endsWith('.swift')) stack.add('Swift');
    if (f.endsWith('.kt') || f.endsWith('.kts')) stack.add('Kotlin');
    if (f.endsWith('.css') || f.endsWith('.scss')) stack.add('CSS');
    if (f.includes('Dockerfile') || f.endsWith('.dockerfile')) stack.add('Docker');
    if (f.endsWith('.tf')) stack.add('Terraform');
    if (f.includes('package.json')) stack.add('Node.js');
    if (f.includes('requirements.txt') || f.includes('Pipfile')) stack.add('Python');
    if (f.includes('go.mod')) stack.add('Go');
    if (f.includes('Cargo.toml')) stack.add('Rust');
  }
  return [...stack].slice(0, 6);
}

function findOwner(filePath: string, codeowners: { pattern: string; owners: string[] }[]): string | null {
  // Simple matching — last match wins (same as GitHub CODEOWNERS)
  let owner: string | null = null;
  for (const entry of codeowners) {
    const pattern = entry.pattern.replace(/\*/g, '.*');
    if (new RegExp(pattern).test(filePath) && entry.owners.length > 0) {
      owner = entry.owners[0].replace('@', '');
    }
  }
  return owner;
}

export default router;
