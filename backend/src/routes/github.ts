import { Router, Request, Response } from 'express';
import { getRepoInfo, getRecentCommits, getCodeOwners, getMockRepoInfo } from '../services/githubService';

const router = Router();

// GET /api/github/repos/:owner/:repo
router.get('/repos/:owner/:repo', async (req: Request, res: Response) => {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  try {
    if (!process.env.GITHUB_TOKEN) {
      // Return mock data when no token configured
      const mock = getMockRepoInfo(`https://github.com/${owner}/${repo}`);
      res.json({ success: true, data: { repo: mock, commits: [], codeowners: [] }, mock: true });
      return;
    }

    const [repoInfo, commits, codeowners] = await Promise.all([
      getRepoInfo(owner, repo),
      getRecentCommits(owner, repo, 5),
      getCodeOwners(owner, repo),
    ]);

    res.json({
      success: true,
      data: { repo: repoInfo, commits, codeowners },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/github/repos/:owner/:repo/commits
router.get('/repos/:owner/:repo/commits', async (req: Request, res: Response) => {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  const count = parseInt(String(req.query.count)) || 10;
  try {
    if (!process.env.GITHUB_TOKEN) {
      res.json({ success: true, data: [], mock: true });
      return;
    }
    const commits = await getRecentCommits(owner, repo, count);
    res.json({ success: true, data: commits });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
