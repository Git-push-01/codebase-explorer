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

// POST /api/github/inspect
// Body: { owner, repo, componentName?, className?, tagName?, textContent?, dataAttributes? }
// Returns: matching source files with relevant code snippets
router.post('/inspect', async (req: Request, res: Response) => {
  try {
    const { owner, repo, componentName, className, tagName, textContent, dataAttributes } = req.body;
    if (!owner || !repo) {
      res.status(400).json({ success: false, error: 'owner and repo are required' });
      return;
    }

    const results: any[] = [];

    // 1. If we have a React component name, find files matching it
    if (componentName) {
      const files = await findFilesByName(owner, repo, componentName);
      for (const filePath of files.slice(0, 5)) {
        const file = await getFileContent(owner, repo, filePath);
        if (file) {
          // Extract the component definition and surrounding context
          const lines = file.content.split('\n');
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
              // Grab this line plus a few around it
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
            htmlUrl: file.htmlUrl,
            language: filePath.split('.').pop() || 'text',
            totalLines: lines.length,
            snippets: snippets.slice(0, 30),
            fullContent: file.content,
          });
        }
      }
    }

    // 2. Search for className references in the codebase
    if (className && results.length === 0) {
      const classNames = className.split(/\s+/).filter((c: string) => c.length > 3);
      for (const cls of classNames.slice(0, 2)) {
        // Try GitHub search API first
        let searchResults = await searchCodeInRepo(owner, repo, cls);

        // Fallback: if GitHub search returns nothing, scan source files directly
        if (searchResults.length === 0) {
          const tree = await getRepoTree(owner, repo);
          const sourceFiles = tree.filter(p =>
            /\.(tsx?|jsx?|html|css|scss|vue|svelte)$/.test(p)
          ).slice(0, 30);
          for (const filePath of sourceFiles) {
            const file = await getFileContent(owner, repo, filePath);
            if (file) {
              const lines = file.content.split('\n');
              const matches: Array<{ lineNumber: number; line: string }> = [];
              lines.forEach((line, i) => {
                if (line.includes(cls)) {
                  matches.push({ lineNumber: i + 1, line: line.trimEnd() });
                }
              });
              if (matches.length > 0) {
                searchResults.push({
                  path: filePath,
                  htmlUrl: file.htmlUrl,
                  matches: matches.slice(0, 10),
                });
              }
            }
          }
        }

        for (const sr of searchResults.slice(0, 3)) {
          const file = await getFileContent(owner, repo, sr.path);
          results.push({
            type: 'className',
            matchedClass: cls,
            filePath: sr.path,
            htmlUrl: sr.htmlUrl,
            language: sr.path.split('.').pop() || 'text',
            snippets: sr.matches,
            fullContent: file?.content || '',
          });
        }
      }
    }

    // 3. Search for text content
    if (textContent && results.length === 0 && textContent.length >= 4 && textContent.length <= 60) {
      let searchResults = await searchCodeInRepo(owner, repo, textContent);

      // Fallback: scan source files directly
      if (searchResults.length === 0) {
        const tree = await getRepoTree(owner, repo);
        const sourceFiles = tree.filter(p =>
          /\.(tsx?|jsx?|html|css|scss|vue|svelte)$/.test(p)
        ).slice(0, 30);
        for (const filePath of sourceFiles) {
          const file = await getFileContent(owner, repo, filePath);
          if (file) {
            const lines = file.content.split('\n');
            const matches: Array<{ lineNumber: number; line: string }> = [];
            lines.forEach((line, i) => {
              if (line.toLowerCase().includes(textContent.toLowerCase())) {
                matches.push({ lineNumber: i + 1, line: line.trimEnd() });
              }
            });
            if (matches.length > 0) {
              searchResults.push({
                path: filePath,
                htmlUrl: file.htmlUrl,
                matches: matches.slice(0, 10),
              });
            }
          }
        }
      }

      for (const sr of searchResults.slice(0, 3)) {
        const file = await getFileContent(owner, repo, sr.path);
        results.push({
          type: 'textContent',
          matchedText: textContent,
          filePath: sr.path,
          htmlUrl: sr.htmlUrl,
          language: sr.path.split('.').pop() || 'text',
          snippets: sr.matches,
          fullContent: file?.content || '',
        });
      }
    }

    res.json({
      success: true,
      data: {
        query: { componentName, className, tagName, textContent },
        results,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
