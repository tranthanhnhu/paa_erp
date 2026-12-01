// Đăng nhập: bcrypt + JWT trong cookie httpOnly. Mỗi request kiểm tra lại tài khoản còn hoạt động
// và tokenVersion (đổi mật khẩu / khóa tài khoản → mọi phiên cũ hết hiệu lực ngay).
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './db/client';
import * as schema from './db/schema';
import { rowToRec } from './db/repo';
import { env } from './env';
import { HttpError, zodMessage, type Session } from './commands';
import { farmClock } from './time';
import type { PermissionSet } from '../src/lib/permissions';
import { withDelegations } from '../src/domain/org';

export const COOKIE = 'paa_session';
const MAX_AGE_DAYS = 30;

declare module 'express-serve-static-core' {
  interface Request {
    session?: Session;
  }
}

function setSessionCookie(res: Response, userId: string, tokenVersion: number) {
  const token = jwt.sign({ sub: userId, tv: tokenVersion }, env.jwtSecret, { expiresIn: `${MAX_AGE_DAYS}d`, algorithm: 'HS256' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: env.secureCookie, maxAge: MAX_AGE_DAYS * 86400_000, path: '/' });
}

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

async function loadSession(userId: string, tv: number): Promise<Session | null> {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u || !u.active || u.tokenVersion !== tv) return null;
  const [p] = await db.select().from(schema.perms).where(eq(schema.perms.userId, userId)).limit(1);
  if (!p) return null;
  // Quyền hiệu lực = quyền gốc + quyền các mảng việc đang được ủy quyền cho người này.
  const dl = (await db.select().from(schema.delegations).where(and(eq(schema.delegations.to, userId), eq(schema.delegations.status, 'active')))).map((r) => rowToRec('delegations', r));
  return { user: rowToRec('users', u), perms: withDelegations(rowToRec('perms', p) as PermissionSet, dl, userId, farmClock().today)! };
}

/** Middleware: gắn req.session nếu cookie hợp lệ. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readCookie(req, COOKIE);
    if (token) {
      const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as { sub: string; tv: number };
      req.session = (await loadSession(payload.sub, payload.tv)) ?? undefined;
    }
  } catch {
    req.session = undefined;
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.session) return next(new HttpError(401, 'Phiên đăng nhập đã hết — vui lòng đăng nhập lại'));
  next();
}

// ——— Chống dò mật khẩu: 8 lần sai / 15 phút cho mỗi IP + tên đăng nhập ———
const FAIL_WINDOW = 15 * 60_000;
const MAX_FAILS = 8;
const fails = new Map<string, { n: number; until: number }>();
function checkRate(key: string) {
  const f = fails.get(key);
  if (f && f.until > Date.now() && f.n >= MAX_FAILS) throw new HttpError(429, 'Sai mật khẩu quá nhiều lần — thử lại sau 15 phút');
}
function recordFail(key: string) {
  const f = fails.get(key);
  const now = Date.now();
  fails.set(key, f && f.until > now ? { n: f.n + 1, until: f.until } : { n: 1, until: now + FAIL_WINDOW });
  if (fails.size > 5000) for (const [k, v] of fails) if (v.until < now) fails.delete(k);
}

async function finishLogin(res: Response, userId: string) {
  const { now } = farmClock();
  await db.update(schema.users).set({ lastLogin: now }).where(eq(schema.users.id, userId));
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  setSessionCookie(res, u.id, u.tokenVersion);
  return { user: rowToRec('users', u), mustChangePassword: u.mustChangePassword };
}

/** Hash giả để so sánh khi không có tài khoản — thời gian phản hồi như nhau. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const LoginBody = z.object({ username: z.string().trim().toLowerCase().min(1).max(40), password: z.string().min(1).max(200) });

export async function login(req: Request, res: Response) {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, 'Nhập tên đăng nhập và mật khẩu');
  const { username, password } = parsed.data;
  const key = `${req.ip}|${username}`;
  checkRate(key);
  const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username)).limit(1);
  const ok = await bcrypt.compare(password, u?.passwordHash || DUMMY_HASH);
  if (!u || !ok) {
    recordFail(key);
    throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu');
  }
  if (!u.active) throw new HttpError(403, 'Tài khoản đã bị khóa — liên hệ quản trị');
  fails.delete(key);
  res.json(await finishLogin(res, u.id));
}

/** Đăng nhập nhanh bằng avatar — chỉ khi DEMO_MODE. */
export async function demoLogin(req: Request, res: Response) {
  if (!env.demoMode) throw new HttpError(404, 'Không hỗ trợ');
  const userId = z.string().max(64).safeParse(req.body?.userId);
  if (!userId.success) throw new HttpError(400, 'Thiếu tài khoản');
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId.data)).limit(1);
  if (!u || !u.active) throw new HttpError(404, 'Không tìm thấy tài khoản');
  res.json(await finishLogin(res, u.id));
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure: env.secureCookie });
  res.json({ ok: true });
}

const PasswordBody = z.object({ current: z.string().min(1).max(200), next: z.string().min(6, 'Mật khẩu mới tối thiểu 6 ký tự').max(200) });

export async function changePassword(req: Request, res: Response) {
  const parsed = PasswordBody.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const me = req.session!.user.id;
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, me)).limit(1);
  if (!(await bcrypt.compare(parsed.data.current, u.passwordHash))) throw new HttpError(400, 'Mật khẩu hiện tại không đúng');
  if (parsed.data.next === parsed.data.current) throw new HttpError(400, 'Mật khẩu mới phải khác mật khẩu cũ');
  await db.update(schema.users)
    .set({ passwordHash: await bcrypt.hash(parsed.data.next, 10), mustChangePassword: false, tokenVersion: sql`${schema.users.tokenVersion} + 1` })
    .where(eq(schema.users.id, me));
  const [after] = await db.select().from(schema.users).where(eq(schema.users.id, me)).limit(1);
  setSessionCookie(res, me, after.tokenVersion);
  res.json({ ok: true });
}

export async function mustChange(userId: string): Promise<boolean> {
  const [u] = await db.select({ m: schema.users.mustChangePassword }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return !!u?.m;
}
