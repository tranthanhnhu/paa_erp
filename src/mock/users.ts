import type { Role } from '@/lib/permissions';

export interface User {
  id: string;
  username: string;
  name: string;
  roles: Role[];
  phone: string;
  color: string;
  active: boolean;
  lastLogin: string;
  /** Shown in the quick-login avatar row. */
  primaryDemo: boolean;
  title: string;
  /** Ảnh đại diện đã tải lên (/uploads/…). */
  avatar?: string;
  /** Đã xoá (ẩn khỏi danh sách, giữ tên trong lịch sử). */
  deleted?: boolean;
  /** Cấp trên trực tiếp (Sếp → quản lý bộ phận → người bên dưới). */
  managerId?: string;
}

/** Demo accounts (password for all: "demo"). Everyone can record thu/chi. */
export const USERS: User[] = [
  { id: 'u-huna', username: 'huna', name: 'Huna', roles: ['OWNER'], phone: '020 5512 3401', color: '#166534', active: true, lastLogin: '2026-11-29T07:12', primaryDemo: true, title: 'Huna (sếp) · toàn quyền' },
  { id: 'u-chien', username: 'chien', name: 'Chiến', roles: ['HERD'], phone: '020 5512 3402', color: '#92400E', active: true, lastLogin: '2026-11-29T05:40', primaryDemo: true, title: 'Bò & thức ăn', managerId: 'u-huna' },
  { id: 'u-tuan', username: 'tuan', name: 'Tuấn', roles: ['WAREHOUSE'], phone: '020 5512 3403', color: '#2563EB', active: true, lastLogin: '2026-11-29T06:05', primaryDemo: true, title: 'Quản lý kho', managerId: 'u-huna' },
  { id: 'u-quang', username: 'quang', name: 'Quang', roles: ['ACCOUNTANT'], phone: '020 5512 3404', color: '#0F766E', active: true, lastLogin: '2026-11-28T17:20', primaryDemo: true, title: 'Kế toán', managerId: 'u-huna' },
  { id: 'u-tung', username: 'tung', name: 'Tùng', roles: ['CROP'], phone: '020 5512 3405', color: '#65A30D', active: true, lastLogin: '2026-11-28T16:02', primaryDemo: true, title: 'Trồng trọt', managerId: 'u-huna' },
  { id: 'u-thuy', username: 'thuy', name: 'Thú y', roles: ['VET'], phone: '020 5512 3407', color: '#DC2626', active: true, lastLogin: '2026-11-29T06:30', primaryDemo: true, title: 'Thú y & ATSH', managerId: 'u-huna' },
  { id: 'u-apu', username: 'apu', name: 'A Pư', roles: ['WORKER'], phone: '020 5512 3408', color: '#7C3AED', active: true, lastLogin: '2026-11-29T05:55', primaryDemo: true, title: 'Tổ chăn nuôi (dưới Chiến)', managerId: 'u-chien' },
  { id: 'u-nhu', username: 'nhu', name: 'Như', roles: ['ADMIN'], phone: '020 5512 3406', color: '#334155', active: true, lastLogin: '2026-11-29T06:48', primaryDemo: true, title: 'IT · quản trị hệ thống', managerId: 'u-huna' },
];

/** Non-account staff referenced in records (drivers, workers). */
export const STAFF = ['Khăm', 'Hùng', 'Long', 'Bình', 'Sơn', 'Tâm'];

/** Danh bạ người dùng hiện hành (store cập nhật sau khi tải dữ liệu từ máy chủ). */
let directory: User[] = USERS;
export const setUserDirectory = (list: User[]) => {
  if (list.length) directory = list;
};
export const userById = (id: string | undefined) => directory.find((u) => u.id === id) ?? USERS.find((u) => u.id === id);
export const userName = (id: string | undefined) => userById(id)?.name ?? id ?? '—';
