import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient, User } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);

interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

interface AuthedRequest extends Request {
  supabase?: SupabaseClient;
  user?: User;
}

function getSupabaseConfig(): SupabaseConfig | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!url || !publishableKey) {
    return null;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
  } catch {
    return null;
  }

  return { url, publishableKey };
}

function createUserClient(config: SupabaseConfig, accessToken: string): SupabaseClient {
  return createClient(config.url, config.publishableKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function isValidIsoDateOnly(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function formatSupabaseError(err: { message?: string; code?: string }): {
  status: number;
  message: string;
} {
  if (err.code === '42P01' || err.message?.includes('relation "public.tasks" does not exist')) {
    return {
      status: 500,
      message:
        'The tasks table is missing in Supabase. Please run supabase/migrations/001_create_tasks.sql in your Supabase SQL Editor.',
    };
  }
  if (err.code === '42501') {
    return { status: 403, message: 'You do not have permission to access this task.' };
  }
  return { status: 500, message: err.message || 'Database request failed.' };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const config = getSupabaseConfig();
  if (!config) {
    res.status(503).json({
      error:
        'Supabase is not configured. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to your environment.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const supabase = createUserClient(config, token);
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  req.supabase = supabase;
  req.user = data.user;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    const config = getSupabaseConfig();
    res.json({ ok: true, supabaseConfigured: Boolean(config) });
  });

  app.get('/api/config', (_req, res) => {
    const config = getSupabaseConfig();
    if (!config) {
      res.json({
        configured: false,
        supabaseUrl: null,
        supabasePublishableKey: null,
      });
      return;
    }

    res.json({
      configured: true,
      supabaseUrl: config.url,
      supabasePublishableKey: config.publishableKey,
    });
  });

  // GET /api/tasks - List non-deleted tasks for the authenticated user
  app.get('/api/tasks', requireAuth, async (req: AuthedRequest, res) => {
    const supabase = req.supabase!;
    const user = req.user!;

    const { data, error } = await supabase
      .from('tasks')
      .select('id, user_id, title, notes, due_date, priority, completed_at, created_at, updated_at, deleted_at')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) {
      const formatted = formatSupabaseError(error);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    res.json({ tasks: data ?? [] });
  });

  // POST /api/tasks - Create a task owned by the authenticated user
  app.post('/api/tasks', requireAuth, async (req: AuthedRequest, res) => {
    const supabase = req.supabase!;
    const user = req.user!;
    const body = (req.body ?? {}) as Record<string, unknown>;

    if (typeof body.title !== 'string' || !body.title.trim()) {
      res.status(400).json({ error: 'Please enter a task title.' });
      return;
    }

    const title = body.title.trim();
    if (title.length > 500) {
      res.status(400).json({ error: 'Task title must be 500 characters or fewer.' });
      return;
    }

    let notes = '';
    if (body.notes !== undefined && body.notes !== null) {
      if (typeof body.notes !== 'string') {
        res.status(400).json({ error: 'Notes must be text.' });
        return;
      }
      notes = body.notes.trim();
      if (notes.length > 4000) {
        res.status(400).json({ error: 'Notes must be 4000 characters or fewer.' });
        return;
      }
    }

    let dueDate: string | null = null;
    if (body.due_date !== undefined && body.due_date !== null && body.due_date !== '') {
      if (typeof body.due_date !== 'string' || !isValidIsoDateOnly(body.due_date)) {
        res.status(400).json({ error: 'Due date must be a valid YYYY-MM-DD date.' });
        return;
      }
      dueDate = body.due_date;
    }

    let priority = 'medium';
    if (body.priority !== undefined && body.priority !== null) {
      if (typeof body.priority !== 'string' || !VALID_PRIORITIES.has(body.priority)) {
        res.status(400).json({ error: 'Priority must be low, medium, or high.' });
        return;
      }
      priority = body.priority;
    }

    // Ownership is strictly derived from the verified authenticated user
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: user.id,
        title,
        notes,
        due_date: dueDate,
        priority,
      })
      .select('id, user_id, title, notes, due_date, priority, completed_at, created_at, updated_at, deleted_at')
      .single();

    if (error) {
      const formatted = formatSupabaseError(error);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    res.status(201).json({ task: data });
  });

  // PATCH /api/tasks/:id - Update fields or toggle completion
  app.patch('/api/tasks/:id', requireAuth, async (req: AuthedRequest, res) => {
    const supabase = req.supabase!;
    const user = req.user!;
    const id = String(req.params.id || '');

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if ('title' in body) {
      if (typeof body.title !== 'string' || !body.title.trim()) {
        res.status(400).json({ error: 'Task title cannot be blank.' });
        return;
      }
      const trimmedTitle = body.title.trim();
      if (trimmedTitle.length > 500) {
        res.status(400).json({ error: 'Task title must be 500 characters or fewer.' });
        return;
      }
      updates.title = trimmedTitle;
    }

    if ('notes' in body) {
      if (body.notes === null) {
        updates.notes = '';
      } else if (typeof body.notes !== 'string') {
        res.status(400).json({ error: 'Notes must be text.' });
        return;
      } else {
        const trimmedNotes = body.notes.trim();
        if (trimmedNotes.length > 4000) {
          res.status(400).json({ error: 'Notes must be 4000 characters or fewer.' });
          return;
        }
        updates.notes = trimmedNotes;
      }
    }

    if ('due_date' in body) {
      if (body.due_date === null || body.due_date === '') {
        updates.due_date = null;
      } else if (typeof body.due_date !== 'string' || !isValidIsoDateOnly(body.due_date)) {
        res.status(400).json({ error: 'Due date must be a valid YYYY-MM-DD date.' });
        return;
      } else {
        updates.due_date = body.due_date;
      }
    }

    if ('priority' in body) {
      if (typeof body.priority !== 'string' || !VALID_PRIORITIES.has(body.priority)) {
        res.status(400).json({ error: 'Priority must be low, medium, or high.' });
        return;
      }
      updates.priority = body.priority;
    }

    if ('completed' in body) {
      if (typeof body.completed !== 'boolean') {
        res.status(400).json({ error: 'Completed flag must be a boolean.' });
        return;
      }
      updates.completed_at = body.completed ? new Date().toISOString() : null;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'No valid fields provided to update.' });
      return;
    }

    const { data, error } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .select('id, user_id, title, notes, due_date, priority, completed_at, created_at, updated_at, deleted_at')
      .maybeSingle();

    if (error) {
      const formatted = formatSupabaseError(error);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    if (!data) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    res.json({ task: data });
  });

  // DELETE /api/tasks/:id - Soft delete task
  app.delete('/api/tasks/:id', requireAuth, async (req: AuthedRequest, res) => {
    const supabase = req.supabase!;
    const user = req.user!;
    const id = String(req.params.id || '');

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const { data, error } = await supabase
      .from('tasks')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .select('id, user_id, title, notes, due_date, priority, completed_at, created_at, updated_at, deleted_at')
      .maybeSingle();

    if (error) {
      const formatted = formatSupabaseError(error);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    if (!data) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    res.json({ deleted: true, task: data });
  });

  // POST /api/tasks/:id/restore - Restore soft-deleted task for Undo
  app.post('/api/tasks/:id/restore', requireAuth, async (req: AuthedRequest, res) => {
    const supabase = req.supabase!;
    const user = req.user!;
    const id = String(req.params.id || '');

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const { data, error } = await supabase
      .from('tasks')
      .update({ deleted_at: null })
      .eq('id', id)
      .eq('user_id', user.id)
      .not('deleted_at', 'is', null)
      .select('id, user_id, title, notes, due_date, priority, completed_at, created_at, updated_at, deleted_at')
      .maybeSingle();

    if (error) {
      const formatted = formatSupabaseError(error);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    if (!data) {
      res.status(404).json({ error: 'Deleted task not found.' });
      return;
    }

    res.json({ task: data });
  });

  // Unknown /api/* handler so API calls don't fall through to HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Done by Day server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
