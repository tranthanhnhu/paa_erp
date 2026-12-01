// Gọi API máy chủ (cùng domain, cookie httpOnly).
import type { CommandInput, CommandName } from '@/domain/commands';
import type { ChangeSet, Collections } from '@/domain/model';
import type { User } from '@/mock/users';
import type { PermissionSet } from './permissions';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: 'GET' | 'POST', url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Mất kết nối mạng — kiểm tra sóng/wifi rồi thử lại');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Lỗi ${res.status}`);
  return data;
}

export interface DemoUser {
  id: string;
  name: string;
  color: string;
  roles: User['roles'];
}
export interface Clock {
  today: string;
  time: string;
  now: string;
}
export interface Me {
  user: User;
  perms: PermissionSet;
  mustChangePassword: boolean;
}
export interface CommandResponse {
  put: ChangeSet['put'];
  del: ChangeSet['del'];
  result: Record<string, unknown>;
}

export const api = {
  config: () => request<{ demoMode: boolean; demoUsers?: DemoUser[] } & Clock>('GET', '/api/config'),
  me: () => request<Me | { user: null }>('GET', '/api/auth/me'),
  login: (username: string, password: string) => request<{ user: User; mustChangePassword: boolean }>('POST', '/api/auth/login', { username, password }),
  demoLogin: (userId: string) => request<{ user: User; mustChangePassword: boolean }>('POST', '/api/auth/demo', { userId }),
  logout: () => request<{ ok: true }>('POST', '/api/auth/logout', {}),
  changePassword: (current: string, next: string) => request<{ ok: true }>('POST', '/api/auth/password', { current, next }),
  version: () => request<{ v: number }>('GET', '/api/version'),
  bootstrap: () => request<{ data: Collections; clock: Clock }>('GET', '/api/bootstrap'),
  cmd: <N extends CommandName>(name: N, input: CommandInput<N>) => request<CommandResponse>('POST', `/api/cmd/${name}`, input),
  resetDemo: () => request<{ ok: true }>('POST', '/api/admin/reset-demo', {}),
};

// ===================== Ảnh =====================
const MAX_SIDE = 1600;

/** Nén ảnh trên máy (≤ 1600 px, JPEG ~80%) để tải nhanh qua 3G/4G. PDF giữ nguyên. */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 600_000 && file.type === 'image/jpeg') {
      bmp.close();
      return file;
    }
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // trình duyệt cũ không giải mã được → gửi nguyên bản
  }
}

export async function uploadPhoto(file: File): Promise<string> {
  const blob = await compressImage(file);
  const fd = new FormData();
  fd.append('file', blob, file.name.replace(/\.[^.]+$/, '') + (blob.type === 'image/jpeg' ? '.jpg' : ''));
  let res: Response;
  try {
    res = await fetch('/api/photos', { method: 'POST', body: fd, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'Mất mạng — chưa tải được ảnh');
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new ApiError(res.status, data.error ?? 'Tải ảnh thất bại');
  return data.url;
}
