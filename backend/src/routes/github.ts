import { Router, Request, Response } from 'express';
import {
  getRepoInfo,
  getRecentCommits,
  getCodeOwners,
  getMockRepoInfo,
  getFileContent,
  searchCodeInRepo,
  findFilesByName,
  getRepoTree,
  detectSourceBranch,
  listBranches,
  getFileBlame,
  getRepoMeta,
  matchCodeOwner,
} from '../services/githubService';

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

// ── File content ─────────────────────────────────────────────────────

// GET /api/github/repos/:owner/:repo/file?path=...&ref=...
router.get('/repos/:owner/:repo/file', async (req: Request, res: Response) => {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  const filePath = String(req.query.path || '');
  const ref = req.query.ref ? String(req.query.ref) : undefined;
  try {
    if (!filePath) {
      res.status(400).json({ success: false, error: 'path query param is required' });
      return;
    }
    const file = await getFileContent(owner, repo, filePath, ref);
    if (!file) {
      res.status(404).json({ success: false, error: 'File not found' });
      return;
    }
    res.json({ success: true, data: file });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Code search ──────────────────────────────────────────────────────

// GET /api/github/repos/:owner/:repo/search?q=...
router.get('/repos/:owner/:repo/search', async (req: Request, res: Response) => {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  const query = String(req.query.q || '');
  try {
    if (!query) {
      res.status(400).json({ success: false, error: 'q query param is required' });
      return;
    }
    const results = await searchCodeInRepo(owner, repo, query);
    res.json({ success: true, data: results });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Find files by name ──────────────────────────────────────────────

// GET /api/github/repos/:owner/:repo/find?name=...
router.get('/repos/:owner/:repo/find', async (req: Request, res: Response) => {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  const name = String(req.query.name || '');
  try {
    if (!name) {
      res.status(400).json({ success: false, error: 'name query param is required' });
      return;
    }
    const files = await findFilesByName(owner, repo, name);
    res.json({ success: true, data: files });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Inspect element — map element info to source code ────────────────

// GET /api/github/repos/:owner/:repo/branches — list all branches
router.get('/repos/:owner/:repo/branches', async (req: Request, res: Response) => {
  const owner = String(req.params.owner);
  const repo = String(req.params.repo);
  try {
    const branches = await listBranches(owner, repo);
    const sourceBranch = await detectSourceBranch(owner, repo);
    res.json({ success: true, data: { branches, sourceBranch } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/github/inspect
// Body: { owner, repo, branch?, componentName?, className?, tagName?, textContent?, dataAttributes? }
// Returns: matching source files with relevant code snippets from the SOURCE branch
router.post('/inspect', async (req: Request, res: Response) => {
  try {
    const { owner, repo, branch, componentName, className, tagName, textContent, dataAttributes } = req.body;
    if (!owner || !repo) {
      res.status(400).json({ success: false, error: 'owner and repo are required' });
      return;
    }

    // Auto-detect the source branch (skip minified deploy branches)
    const sourceBranch = branch || await detectSourceBranch(owner, repo);
    const results: any[] = [];

    // Fetch repo metadata and CODEOWNERS in parallel (used for all results)
    const [repoMeta, codeowners] = await Promise.all([
      getRepoMeta(owner, repo),
      getCodeOwners(owner, repo),
    ]);

    // 1. If we have a React component name, find files matching it on the source branch
    if (componentName) {
      const files = await findFilesByName(owner, repo, componentName, sourceBranch);
      // Filter out built output files
      const sourceFiles = files.filter(f =>
        !f.startsWith('dist/') && !f.startsWith('build/') &&
        !f.startsWith('_next/') && !f.startsWith('.next/') &&
        !f.startsWith('out/')
      );
      for (const filePath of sourceFiles.slice(0, 5)) {
        const file = await getFileContent(owner, repo, filePath, sourceBranch);
        if (file) {
          const lines = file.content.split('\n');
          // Skip minified files (single long line or very high avg line length)
          if (lines.length < 3 && file.content.length > 500) continue;
          const avgLineLen = file.content.length / lines.length;
          if (avgLineLen > 500) continue;

          const snippets: Array<{ lineNumber: number; line: string }> = [];
          const compLower = componentName.toLowerCase();
          lines.forEach((line, i) => {
            const lineLower = line.toLowerCase();
            if (
              lineLower.includes(`function ${compLower}`) ||
              lineLower.includes(`const ${compLower}`) ||
              lineLower.includes(`class ${compLower}`) ||
              lineLower.includes(`export default`) ||
              lineLower.includes(`export function`) ||
              (lineLower.includes('return') && lineLower.includes('('))
            ) {
              const start = Math.max(0, i - 2);
              const end = Math.min(lines.length - 1, i + 8);
              for (let j = start; j <= end; j++) {
                if (!snippets.find(s => s.lineNumber === j + 1)) {
                  snippets.push({ lineNumber: j + 1, line: lines[j] });
                }
              }
            }
          });
          results.push({
            type: 'component',
            filePath,
            branch: sourceBranch,
            htmlUrl: file.htmlUrl,
            language: filePath.split('.').pop() || 'text',
            totalLines: lines.length,
            snippets: snippets.slice(0, 30),
            fullContent: file.content,
          });
        }
      }
    }

    // 2. Search for className references on the source branch
    if (className && results.length === 0) {
      const classNames = className.split(/\s+/).filter((c: string) => c.length > 3);
      for (const cls of classNames.slice(0, 3)) {
        // Scan source files directly on the source branch (more reliable than GitHub search)
        const tree = await getRepoTree(owner, repo, sourceBranch);
        const sourceFiles = tree.filter(p =>
          /\.(tsx?|jsx?|html|css|scss|vue|svelte)$/.test(p) &&
          !p.startsWith('dist/') && !p.startsWith('build/') &&
          !p.startsWith('_next/') && !p.startsWith('.next/')
        ).slice(0, 40);

        for (const filePath of sourceFiles) {
          const file = await getFileContent(owner, repo, filePath, sourceBranch);
          if (file) {
            const lines = file.content.split('\n');
            // Skip minified
            if (lines.length < 3 && file.content.length > 500) continue;

            const matches: Array<{ lineNumber: number; line: string }> = [];
            lines.forEach((line, i) => {
              if (line.includes(cls)) {
                matches.push({ lineNumber: i + 1, line: line.trimEnd() });
              }
            });
            if (matches.length > 0) {
              results.push({
                type: 'className',
                matchedClass: cls,
                filePath,
                branch: sourceBranch,
                htmlUrl: file.htmlUrl,
                language: filePath.split('.').pop() || 'text',
                snippets: matches.slice(0, 10),
                fullContent: file.content,
              });
            }
          }
        }
      }
      // Limit results
      if (results.length > 5) results.length = 5;
    }

    // 3. Search for text content on the source branch
    if (textContent && results.length === 0 && textContent.length >= 4 && textContent.length <= 80) {
      const tree = await getRepoTree(owner, repo, sourceBranch);
      const sourceFiles = tree.filter(p =>
        /\.(tsx?|jsx?|html|css|scss|vue|svelte|json)$/.test(p) &&
        !p.startsWith('dist/') && !p.startsWith('build/') &&
        !p.startsWith('_next/') && !p.startsWith('.next/') &&
        !p.startsWith('node_modules/')
      ).slice(0, 40);

      for (const filePath of sourceFiles) {
        const file = await getFileContent(owner, repo, filePath, sourceBranch);
        if (file) {
          const lines = file.content.split('\n');
          if (lines.length < 3 && file.content.length > 500) continue;

          const matches: Array<{ lineNumber: number; line: string }> = [];
          lines.forEach((line, i) => {
            if (line.toLowerCase().includes(textContent.toLowerCase())) {
              matches.push({ lineNumber: i + 1, line: line.trimEnd() });
            }
          });
          if (matches.length > 0) {
            results.push({
              type: 'textContent',
              matchedText: textContent,
              filePath,
              branch: sourceBranch,
              htmlUrl: file.htmlUrl,
              language: filePath.split('.').pop() || 'text',
              snippets: matches.slice(0, 10),
              fullContent: file.content,
            });
          }
        }
      }
      if (results.length > 5) results.length = 5;
    }

    // 4. If still no results and we have a tag name, try finding relevant component files
    if (results.length === 0 && tagName) {
      const tree = await getRepoTree(owner, repo, sourceBranch);
      const componentFiles = tree.filter(p =>
        /\.(tsx|jsx)$/.test(p) &&
        !p.startsWith('dist/') && !p.startsWith('build/')
      );
      // Show the most relevant component files for the page
      for (const filePath of componentFiles.slice(0, 5)) {
        const file = await getFileContent(owner, repo, filePath, sourceBranch);
        if (file) {
          const lines = file.content.split('\n');
          if (lines.length < 3 && file.content.length > 500) continue;
          const snippets = lines.slice(0, 20).map((line, i) => ({
            lineNumber: i + 1,
            line,
          }));
          results.push({
            type: 'relatedComponent',
            filePath,
            branch: sourceBranch,
            htmlUrl: file.htmlUrl,
            language: filePath.split('.').pop() || 'text',
            totalLines: lines.length,
            snippets,
            fullContent: file.content,
          });
        }
      }
    }

    // ── Enrich results with blame info and team ownership ──
    for (const result of results) {
      // Get last commit info for the file (blame)
      const blame = await getFileBlame(owner, repo, result.filePath, sourceBranch);
      if (blame) {
        result.blame = blame;
      }
      // Match file path to CODEOWNERS
      const owners = matchCodeOwner(result.filePath, codeowners);
      if (owners.length > 0) {
        result.teamOwners = owners;
      }
    }

    res.json({
      success: true,
      data: {
        query: { componentName, className, tagName, textContent },
        sourceBranch,
        repoMeta,
        results,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
