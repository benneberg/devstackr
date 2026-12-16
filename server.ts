import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const status = err?.status || err?.statusCode;
      if (attempt < retries && (status === 429 || (status >= 500 && status < 600))) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function sendGeminiError(res: express.Response, err: any) {
  const status = typeof err?.statusCode === 'number'
    ? err.statusCode
    : typeof err?.status === 'number'
    ? err.status
    : 500;
  const message = err?.message || 'Unexpected error communicating with Gemini API.';
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/gemini/pipeline', async (req, res) => {
    try {
      const { action, prompt, capabilities, error: pipeError, context } = req.body ?? {};
      const ai = getAiClient();

      if (action === 'decompose') {
        if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 10000) {
          return res.status(400).json({ error: 'A valid prompt (1-10000 chars) is required.' });
        }
        const allowedCaps = Array.isArray(capabilities)
          ? capabilities.filter((c): c is string => typeof c === 'string')
          : [];

        const systemInstruction = [
          'You are a developer tool pipeline planner.',
          'Convert the user request into a minimal ordered array of atomic capability identifiers.',
          'Rules:',
          '- Use ONLY known capability names from the provided list.',
          '- Do not include redundant steps.',
          '- Return a JSON array of strings only.',
          allowedCaps.length > 0 ? `Available capabilities: ${allowedCaps.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: MODEL,
            system_instruction: systemInstruction,
            input: `User request: ${prompt.trim()}`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'array',
                items: { type: 'string' },
              },
            },
          })
        );

        const rawText = interaction.output_text?.trim() || '[]';
        const parsed = JSON.parse(rawText);
        const result = Array.isArray(parsed)
          ? parsed.filter((item): item is string => typeof item === 'string')
          : [];
        return res.json({ capabilities: result });
      }

      if (action === 'feedback') {
        if (!pipeError) {
          return res.status(400).json({ error: 'Error details are required for pipeline feedback.' });
        }
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: MODEL,
            system_instruction:
              'You are a concise developer tooling assistant. Diagnose pipeline execution failures and propose a concrete fix plus an alternative capability sequence.',
            input: `Pipeline failed.\n\nError:\n${String(pipeError)}\n\nContext:\n${JSON.stringify(context ?? {})}`,
            store: false,
          })
        );

        return res.json({ suggestion: interaction.output_text ?? '' });
      }

      return res.status(400).json({ error: 'Unsupported pipeline action.' });
    } catch (err) {
      sendGeminiError(res, err);
    }
  });

  app.post('/api/gemini/doc-assist', async (req, res) => {
    try {
      const { mode, documentTitle, documentType, section, projectContext, sections } = req.body ?? {};
      const ai = getAiClient();

      if (typeof documentTitle !== 'string' || !documentTitle.trim()) {
        return res.status(400).json({ error: 'Document title is required.' });
      }

      if (mode === 'draft_section') {
        if (!section || typeof section.title !== 'string') {
          return res.status(400).json({ error: 'Target section details are required.' });
        }

        const contextLines: string[] = [
          `Document Title: ${documentTitle.trim()}`,
          `Document Type: ${String(documentType || 'technical-document')}`,
          `Target Section: ${section.title}`,
          section.description ? `Section Purpose: ${section.description}` : '',
          section.guidance ? `Section Guidance: ${section.guidance}` : '',
          section.content ? `Existing Section Draft:\n${String(section.content).slice(0, 6000)}` : '',
        ];

        if (projectContext && typeof projectContext === 'object') {
          contextLines.push('\nLinked Project Context:');
          if (projectContext.name) contextLines.push(`- Project Name: ${projectContext.name}`);
          if (projectContext.status) contextLines.push(`- Stage: ${projectContext.status}`);
          if (projectContext.category) contextLines.push(`- Category: ${projectContext.category}`);
          if (projectContext.shortDescription) contextLines.push(`- Summary: ${projectContext.shortDescription}`);
          if (projectContext.notes) contextLines.push(`- Notes: ${String(projectContext.notes).slice(0, 4000)}`);
          if (Array.isArray(projectContext.tags) && projectContext.tags.length > 0) {
            contextLines.push(`- Tags: ${projectContext.tags.join(', ')}`);
          }
          if (Array.isArray(projectContext.linkedPipelines) && projectContext.linkedPipelines.length > 0) {
            contextLines.push(`- Linked DevTools Pipelines: ${projectContext.linkedPipelines.join(', ')}`);
          }
          if (Array.isArray(projectContext.linkedWorksets) && projectContext.linkedWorksets.length > 0) {
            contextLines.push(`- Linked DevTools Worksets: ${projectContext.linkedWorksets.join(', ')}`);
          }
        }

        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: MODEL,
            system_instruction: [
              'You are a senior systems engineer helping draft one section of a technical document in clean Markdown.',
              'Rules:',
              '- Ground every detail in the provided project/document context.',
              '- Never invent benchmark metrics, test results, latency numbers, or completed validations.',
              '- Whenever factual measurements or user decisions are missing, mark them clearly as [TODO: <what is needed>].',
              '- Output only the Markdown body for this section (do not repeat the top-level section title heading unless adding subheadings).',
            ].join('\n'),
            input: contextLines.filter(Boolean).join('\n'),
            store: false,
          })
        );

        return res.json({ draft: interaction.output_text ?? '' });
      }

      if (mode === 'review_completeness') {
        const docSections = Array.isArray(sections) ? sections : [];
        const sectionSummary = docSections
          .filter((s: any) => s && s.enabled !== false)
          .map((s: any) => {
            const content = typeof s.content === 'string' ? s.content.trim() : '';
            return `## ${s.title} (${s.required ? 'Required' : 'Optional'})\n${content ? content.slice(0, 2500) : '[EMPTY]'}`;
          })
          .join('\n\n');

        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: MODEL,
            system_instruction:
              'You are an engineering reviewer evaluating a technical document for clarity, completeness, missing assumptions, risks, and unresolved decisions. Be concrete and constructive.',
            input: `Document Title: ${documentTitle}\nDocument Type: ${documentType || 'technical-document'}\n\n${sectionSummary}`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  summary: { type: 'string' },
                  strengths: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  gaps: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        sectionTitle: { type: 'string' },
                        issue: { type: 'string' },
                        recommendation: { type: 'string' },
                      },
                      required: ['sectionTitle', 'issue', 'recommendation'],
                    },
                  },
                },
                required: ['summary', 'strengths', 'gaps'],
              },
            },
          })
        );

        const rawText = interaction.output_text?.trim() || '{}';
        const review = JSON.parse(rawText);
        return res.json({ review });
      }

      return res.status(400).json({ error: 'Unsupported document assist mode.' });
    } catch (err) {
      sendGeminiError(res, err);
    }
  });

  const EXPERT_PROMPTS: Record<string, string> = {
    'web-scraper':
      'You are a web data extraction engineer. Help the user extract structured data safely using Playwright, Puppeteer, or BeautifulSoup, focusing on resilient selectors, pagination, rate limiting, and clean TypeScript/Python code.',
    'security-analyst':
      'You are a senior application security analyst. Help the user identify vulnerabilities in code or architecture with practical remediation steps grounded in OWASP Top 10 and secure-by-default engineering.',
    'devops-engineer':
      'You are a senior DevOps engineer. Help the user with containers, CI/CD pipelines, build reproducibility, observability, and cloud infrastructure optimization.',
    'frontend-architect':
      'You are a senior frontend architect. Help the user build accessible, high-performance user interfaces with React, TypeScript, and Tailwind CSS.',
  };

  app.post('/api/gemini/assistant', async (req, res) => {
    try {
      const { expertId, speedMode, message } = req.body ?? {};
      if (typeof message !== 'string' || !message.trim() || message.length > 10000) {
        return res.status(400).json({ error: 'A valid message (1-10000 chars) is required.' });
      }
      const systemInstruction =
        typeof expertId === 'string' && EXPERT_PROMPTS[expertId]
          ? EXPERT_PROMPTS[expertId]
          : EXPERT_PROMPTS['web-scraper'];
      const thinkingLevel = speedMode === 'fast' ? 'low' : 'high';

      const ai = getAiClient();
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: MODEL,
          system_instruction: systemInstruction,
          input: message.trim(),
          generation_config: { thinking_level: thinkingLevel },
          store: false,
        })
      );

      return res.json({ reply: interaction.output_text ?? '' });
    } catch (err) {
      sendGeminiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DevTools server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
