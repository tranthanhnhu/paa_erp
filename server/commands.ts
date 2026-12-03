// Chạy lệnh nghiệp vụ: kiểm tra đầu vào → quyền → ảnh → khóa ghi toàn cục → đọc → xử lý → ghi → nhật ký.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { drizzle } from 'drizzle-orm/mysql2';
import { eq, inArray, sql } from 'drizzle-orm';
import type { ZodError } from 'zod';
import { canDo, type PermissionSet } from '../src/lib/permissions';
import type { User } from '../src/mock/users';
import { COMMANDS, CmdError, type AnyCommand, type Ctx } from '../src/domain/commands';
import { applySettings } from '../src/domain/settings';
import { PHOTO_URL_RE, type ChangeSet, type Collections, type CollKey } from '../src/domain/model';
import { pool, db } from './db/client';
import * as schema from './db/schema';
import { loadCollections, writeChanges } from './db/repo';
import { farmClock } from './time';

export interface Session {
  user: User;
  perms: PermissionSet;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

const LOCK = 'paa_farm_cmd';

export function zodMessage(e: ZodError): string {
  const i = e.issues[0];
  const where = i.path.length ? ` (${i.path.join('.')})` : '';
  return `${i.message}${where}`;
}

/** Mật khẩu tạm dễ đọc qua điện thoại: 3 chữ + 4 số, bỏ ký tự dễ nhầm. */
export function tempPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  const pick = (s: string) => s[crypto.randomInt(s.length)];
  return `${pick(letters)}${pick(letters)}${pick(letters)}${crypto.randomInt(1000, 10000)}`;
}

function collectPhotoUrls(v: unknown, out: Set<string>) {
  if (typeof v === 'string') {
    if (PHOTO_URL_RE.test(v)) out.add(v);
  } else if (Array.isArray(v)) v.forEach((x) => collectPhotoUrls(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => collectPhotoUrls(x, out));
}

/** Truy cập bảng không khai báo trong `reads` là lỗi lập trình — báo ngay thay vì đọc mảng rỗng. */
function guard(st: Partial<Collections>, reads: readonly CollKey[]): Collections {
  return new Proxy(st as Collections, {
    get(target, k) {
      if (typeof k === 'string' && !reads.includes(k as CollKey)) throw new Error(`Lệnh đọc bảng "${k}" nhưng không khai báo trong reads`);
      return target[k as CollKey];
    },
  });
}

export async function runCommand(name: string, body: unknown, session: Session): Promise<{ changes: ChangeSet; result?: Record<string, unknown> }> {
  const def = (COMMANDS as unknown as Record<string, AnyCommand>)[name];
  if (!def) throw new HttpError(404, `Không có lệnh ${name}`);

  // Quyền theo module kiểm tra TRƯỚC khi đọc dữ liệu gửi lên (không lộ thông tin cho người không có quyền).
  const clock = farmClock();
  const denied = () => new HttpError(403, 'Bạn không có quyền thực hiện thao tác này');
  if (Array.isArray(def.allow) && !canDo(session.perms, def.allow[0], def.allow[1])) throw denied();

  const parsed = def.input.safeParse(body ?? {});
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const input = parsed.data;
  if (typeof def.allow === 'function' && !def.allow(baseCtx(session, clock), input)) throw denied();

  const urls = new Set<string>();
  collectPhotoUrls(input, urls);
  if (urls.size) {
    const ids = [...urls].map((u) => u.slice('/uploads/'.length, '/uploads/'.length + 36));
    const found = await db.select({ id: schema.photos.id }).from(schema.photos).where(inArray(schema.photos.id, ids));
    if (found.length !== new Set(ids).size) throw new HttpError(400, 'Có ảnh chưa tải lên xong — thử lại');
  }

  const conn = await pool.getConnection();
  try {
    const [rows] = (await conn.query('SELECT GET_LOCK(?, 20) AS ok', [LOCK])) as unknown as [{ ok: number }[]];
    if (rows[0]?.ok !== 1) throw new HttpError(503, 'Máy chủ đang bận, thử lại sau ít giây');
    try {
      const cdb = drizzle(conn as never, { schema, mode: 'default' });
      return await cdb.transaction(async (tx) => {
        // Cấu hình trại (barem bồn dầu, tỉ giá, khu chuồng…) đọc mới mỗi lệnh — luôn đúng bản đang lưu.
        applySettings((await loadCollections(tx, ['settings'])).settings);
        const st = guard(await loadCollections(tx, def.reads), def.reads);
        const passwords = new Map<string, { p: string; temp: boolean }>();
        const ctx: Ctx = {
          ...baseCtx(session, clock),
          setPassword: (userId, given) => {
            const p = given ?? tempPassword();
            passwords.set(userId, { p, temp: !given });
            return p;
          },
        };
        let out;
        try {
          out = def.run(st, input, ctx);
        } catch (e) {
          if (e instanceof CmdError) throw new HttpError(e.status, e.message);
          throw e;
        }
        const changes = await writeChanges(tx, { put: out.put ?? {}, del: out.del ?? {} });
        for (const [userId, { p, temp }] of passwords) {
          await tx.update(schema.users)
            .set({ passwordHash: await bcrypt.hash(p, 10), mustChangePassword: temp, tokenVersion: sql`${schema.users.tokenVersion} + 1` })
            .where(eq(schema.users.id, userId));
        }
        await tx.insert(schema.auditLog).values({ at: clock.now, userId: session.user.id, command: name, input: redact(name, input), ok: true });
        return { changes, result: out.result };
      });
    } finally {
      await conn.query('SELECT RELEASE_LOCK(?)', [LOCK]).catch(() => undefined);
    }
  } finally {
    conn.release();
  }
}

function baseCtx(session: Session, clock: ReturnType<typeof farmClock>): Ctx {
  const used = new Set<string>();
  const mmdd = clock.today.slice(5).replace('-', '');
  return {
    user: session.user,
    perms: session.perms,
    ...clock,
    id: (prefix) => {
      let v: string;
      do v = `${prefix}-${mmdd}-${crypto.randomBytes(4).readUInt32BE().toString(36).toUpperCase().padStart(5, '0').slice(-5)}`;
      while (used.has(v));
      used.add(v);
      return v;
    },
    setPassword: () => {
      throw new Error('setPassword chỉ dùng trong transaction');
    },
  };
}

function redact(name: string, input: unknown): string {
  const s = JSON.stringify(input);
  return name.startsWith('admin.') ? s.replace(/"password"\s*:\s*"[^"]*"/g, '"password":"***"') : s.slice(0, 20000);
}

/** Ghi lỗi nghiệp vụ vào nhật ký (ngoài transaction đã rollback). */
export async function auditFailure(userId: string, name: string, err: string) {
  try {
    await db.insert(schema.auditLog).values({ at: farmClock().now, userId, command: name.slice(0, 40), ok: false, error: err.slice(0, 300) });
  } catch {
    /* không chặn phản hồi vì nhật ký */
  }
}
