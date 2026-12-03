import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { asc, eq, sql } from 'drizzle-orm';
import * as schema from './db/schema';
import { authenticate, requireAuth, login, demoLogin, logout, changePassword, mustChange } from './auth';
import { runCommand, auditFailure, HttpError } from './commands';
import { bootstrapFor, filterFor } from './bootstrap';
import { uploadPhoto } from './uploads';
import { seedDatabase } from './db/seed';
import { db } from './db/client';
import { env } from './env';
import { farmClock } from './time';

type Handler = (req: Request, res: Response) => Promise<unknown> | unknown;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(fn(req, res)).catch(next);
};

/** Chặn POST từ trang web khác (bổ sung cho cookie SameSite=Lax). */
function sameOrigin(req: Request, _res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.headers.origin;
  if (origin) {
    const hosts = [req.headers.host, ...String(req.headers['x-forwarded-host'] ?? '').split(',')].map((h) => h?.trim()).filter(Boolean);
    try {
      if (!hosts.includes(new URL(origin).host)) return next(new HttpError(403, 'Yêu cầu không hợp lệ'));
    } catch {
      return next(new HttpError(403, 'Yêu cầu không hợp lệ'));
    }
  }
  next();
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    next();
  });

  const api = express.Router();
  api.use(express.json({ limit: '1mb' }));
  api.use(sameOrigin);
  api.use(authenticate);

  api.get('/health', wrap(async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ ok: true, time: farmClock().now });
  }));
  api.get('/config', wrap(async (_req, res) => {
    const demoUsers = env.demoMode
      ? (await db.select({ id: schema.users.id, name: schema.users.name, color: schema.users.color, roles: schema.users.roles, active: schema.users.active, demo: schema.users.primaryDemo }).from(schema.users).orderBy(asc(schema.users.sortPos)))
          .filter((u) => u.active && u.demo).map(({ id, name, color, roles }) => ({ id, name, color, roles }))
      : undefined;
    res.json({ demoMode: env.demoMode, demoUsers, ...farmClock() });
  }));
  /** Số thứ tự thay đổi mới nhất — máy khách hỏi định kỳ, chỉ tải lại dữ liệu khi số này đổi. */
  api.get('/version', requireAuth, wrap(async (_req, res) => {
    const [r] = await db.select({ v: sql<number>`coalesce(max(${schema.auditLog.id}), 0)` }).from(schema.auditLog).where(eq(schema.auditLog.ok, true));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ v: Number(r?.v ?? 0) });
  }));

  api.post('/auth/login', wrap(login));
  api.post('/auth/demo', wrap(demoLogin));
  api.post('/auth/logout', logout);
  api.get('/auth/me', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = req.session;
    if (!s) return res.json({ user: null });
    res.json({ user: s.user, perms: s.perms, mustChangePassword: await mustChange(s.user.id) });
  }));
  api.post('/auth/password', requireAuth, wrap(changePassword));

  api.get('/bootstrap', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: await bootstrapFor(req.session!), clock: farmClock() });
  }));

  api.post('/cmd/:name', requireAuth, wrap(async (req, res) => {
    const name = String(req.params.name);
    try {
      const { changes, result } = await runCommand(name, req.body, req.session!);
      res.json({ put: filterFor(changes.put, req.session!), del: changes.del, result: result ?? {} });
    } catch (e) {
      if (e instanceof HttpError && e.status < 500) await auditFailure(req.session!.user.id, name, e.message);
      throw e;
    }
  }));

  api.post('/photos', requireAuth, wrap(uploadPhoto));

  api.post('/admin/reset-demo', requireAuth, wrap(async (req, res) => {
    if (!env.demoMode) throw new HttpError(404, 'Không hỗ trợ');
    if (!req.session!.user.roles.some((r) => r === 'OWNER' || r === 'ADMIN')) throw new HttpError(403, 'Chỉ chủ trại / IT');
    await seedDatabase(db, { mode: 'demo', passwords: 'demo' });
    // Ghi nhật ký để máy khác thấy "số phiên bản" đổi và tải lại dữ liệu.
    await db.insert(schema.auditLog).values({ at: farmClock().now, userId: req.session!.user.id, command: 'admin.resetDemo', ok: true });
    res.json({ ok: true });
  }));

  api.use((_req, _res, next) => next(new HttpError(404, 'Không tìm thấy')));
  app.use('/api', api);

  // Ảnh: chỉ người đã đăng nhập mới xem được.
  app.use('/uploads', authenticate, requireAuth, express.static(env.uploadDir, { immutable: true, maxAge: '365d', dotfiles: 'deny', index: false, fallthrough: false }));

  // Giao diện (vite build). HashRouter → mọi đường dẫn khác trả index.html.
  if (fs.existsSync(env.staticDir)) {
    app.use(express.static(env.staticDir, {
      index: false,
      setHeaders: (res, file) => {
        if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(env.staticDir, 'index.html'));
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError ? err.status : (err as { status?: number })?.status === 404 ? 404 : 500;
    if (status >= 500) console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
    const message = status >= 500 ? 'Lỗi máy chủ — thử lại hoặc báo IT' : err instanceof Error ? err.message : 'Lỗi';
    if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/uploads')) res.status(status).json({ error: message });
    else res.status(status).type('text').send(message);
  });
  return app;
}
