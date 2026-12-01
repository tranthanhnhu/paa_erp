// Trạng thái ứng dụng. Dữ liệu nghiệp vụ lấy từ máy chủ (GET /api/bootstrap);
// mọi thay đổi đi qua run(lệnh) → máy chủ kiểm tra & ghi MySQL → trả bản ghi đã đổi → cập nhật store.
import { useMemo } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { setUserDirectory, type User } from '@/mock/users';
import type { Animal, HerdMovement } from '@/mock/herd';
import type { FeedCheck } from '@/mock/feed';
import type { VetSchedule, MedicalCase, MorningRound } from '@/mock/vet';
import type { Fertilizing, Inspection, HarvestLog, Plot } from '@/mock/crop';
import type { Item, StockLot, ToolLoan, StockTxn, FuelCount } from '@/mock/warehouse';
import type { CashEntry } from '@/mock/finance';
import type { WorkReport, Task, ReportSchedule } from '@/mock/work';
import type { Approval } from '@/mock/approvals';
import type { PermissionSet, Role } from '@/lib/permissions';
import type { CommandInput, CommandName } from '@/domain/commands';
import { applySettings } from '@/domain/settings';
import { withDelegations } from '@/domain/org';
import { TODAY_ISO } from '@/lib/format';
import { applyChanges, COLL_KEYS, type Collections, type CollKey, type StockCount, type Notification } from '@/domain/model';
import { api, ApiError, type DemoUser } from '@/lib/api';
import { toast } from './toast';

export type { StockCount, Notification };

/** Dữ liệu trong store: các collection + vài dạng tra cứu nhanh dẫn xuất. */
type Data = Omit<Collections, 'perms'> & {
  permList: PermissionSet[];
  perms: Record<string, PermissionSet>;
  cashLockedMonths: string[];
  readNotifs: string[];
};

function emptyData(): Data {
  const d = Object.fromEntries(COLL_KEYS.filter((k) => k !== 'perms').map((k) => [k, []])) as unknown as Omit<Collections, 'perms'>;
  return { ...d, permList: [], perms: {}, cashLockedMonths: [], readNotifs: [] };
}

function derived(d: Pick<Data, 'permList' | 'cashLocks' | 'notifReads'>) {
  return {
    perms: Object.fromEntries(d.permList.map((p) => [p.userId, p])),
    cashLockedMonths: d.cashLocks.map((l) => l.id),
    readNotifs: d.notifReads.map((r) => r.notifId),
  };
}

function fromCollections(c: Collections): Data {
  const { perms, ...rest } = c;
  const base = { ...rest, permList: perms };
  return { ...base, ...derived(base) };
}

export type RunOptions<R> = {
  /** Thông báo khi thành công (chuỗi hoặc hàm theo kết quả). */
  toast?: string | ((r: R) => string);
  kind?: 'success' | 'info';
};

export interface AppState extends Data {
  status: 'boot' | 'anon' | 'loading' | 'ready';
  userId: string | null;
  activeRole: Role | null;
  viewAsId: string | null;
  theme: 'light' | 'dark';
  online: boolean;
  demoMode: boolean;
  demoUsers: DemoUser[];
  mustChangePassword: boolean;
  version: number;

  init: () => Promise<void>;
  login: (username: string, password: string) => Promise<User>;
  loginAs: (userId: string) => Promise<User>;
  logout: () => Promise<void>;
  refresh: (opts?: { ifChanged?: boolean }) => Promise<void>;
  /** Chạy lệnh trên máy chủ. Trả về kết quả, hoặc null nếu lỗi (đã hiện thông báo lỗi). */
  run: <N extends CommandName>(name: N, input: CommandInput<N>, opts?: RunOptions<Record<string, unknown>>) => Promise<Record<string, unknown> | null>;
  markNotifRead: (ids: string[]) => void;
  resetDemo: () => Promise<void>;
  passwordChanged: () => void;

  setActiveRole: (r: Role) => void;
  setViewAs: (userId: string | null) => void;
  setTheme: (t: 'light' | 'dark') => void;
  setOnline: (v: boolean) => void;
}

const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* chế độ riêng tư / hết bộ nhớ */
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

const inFlight = new Set<string>();
let booting = false;

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      const load = async () => {
        const { data } = await api.bootstrap();
        const v = await api.version().catch(() => ({ v: get().version }));
        setUserDirectory(data.users);
        applySettings(data.settings);
        set({ ...fromCollections(data), status: 'ready', version: v.v });
      };
      const signedIn = async (user: User, mustChangePassword: boolean) => {
        const prev = get();
        set({ userId: user.id, activeRole: prev.userId === user.id && prev.activeRole && user.roles.includes(prev.activeRole) ? prev.activeRole : user.roles[0], viewAsId: null, mustChangePassword, status: 'loading' });
        await load();
        return user;
      };
      const signedOut = () => set({ ...emptyData(), status: 'anon', userId: null, viewAsId: null, mustChangePassword: false });

      return {
        ...emptyData(),
        status: 'boot',
        userId: null,
        activeRole: null,
        viewAsId: null,
        theme: 'light',
        online: typeof navigator === 'undefined' ? true : navigator.onLine,
        demoMode: false,
        demoUsers: [],
        mustChangePassword: false,
        version: 0,

        init: async () => {
          if (booting) return;
          booting = true;
          const cfg = await api.config().catch(() => null);
          if (cfg) set({ demoMode: cfg.demoMode, demoUsers: cfg.demoUsers ?? [] });
          try {
            const me = await api.me();
            if (me.user) await signedIn(me.user, (me as { mustChangePassword: boolean }).mustChangePassword);
            else signedOut();
          } catch (e) {
            if (e instanceof ApiError && e.status === 0) toast.error(e.message);
            signedOut();
          }
        },
        login: async (username, password) => {
          const r = await api.login(username, password);
          return signedIn(r.user, r.mustChangePassword);
        },
        loginAs: async (userId) => {
          const r = await api.demoLogin(userId);
          return signedIn(r.user, r.mustChangePassword);
        },
        logout: async () => {
          await api.logout().catch(() => undefined);
          signedOut();
        },
        refresh: async (opts) => {
          if (get().status !== 'ready') return;
          try {
            if (opts?.ifChanged) {
              const { v } = await api.version();
              if (v === get().version) return;
            }
            await load();
          } catch (e) {
            if (e instanceof ApiError && e.status === 401) signedOut();
          }
        },
        run: async (name, input, opts = {}) => {
          const key = `${name}:${JSON.stringify(input)}`;
          if (inFlight.has(key)) return null; // chặn bấm 2 lần
          inFlight.add(key);
          try {
            const r = await api.cmd(name, input);
            const s = get();
            const patch: Partial<Data> = {};
            for (const k of new Set([...Object.keys(r.put), ...Object.keys(r.del)]) as Set<CollKey>) {
              if (k === 'perms') patch.permList = applyChanges('perms', s.permList, r.put.perms, r.del.perms);
              else (patch as Record<string, unknown>)[k] = applyChanges(k, s[k] as never, r.put[k] as never, r.del[k]);
            }
            const next = { ...s, ...patch };
            if (patch.users) setUserDirectory(patch.users);
            if (patch.settings) applySettings(patch.settings);
            set({ ...patch, ...derived(next), version: s.version + 1 });
            if (opts.toast) toast[opts.kind ?? 'success'](typeof opts.toast === 'function' ? opts.toast(r.result) : opts.toast);
            return r.result;
          } catch (e) {
            const msg = e instanceof Error ? e.message : 'Có lỗi xảy ra';
            toast.error(msg);
            if (e instanceof ApiError && e.status === 401) signedOut();
            return null;
          } finally {
            inFlight.delete(key);
          }
        },
        markNotifRead: (ids) => {
          const s = get();
          const fresh = ids.filter((i) => !s.readNotifs.includes(i));
          if (!fresh.length || !s.userId) return;
          // Cập nhật ngay trên máy, ghi máy chủ phía sau (không cần thông báo).
          const notifReads = [...s.notifReads, ...fresh.map((n) => ({ id: `${s.userId}|${n}`, userId: s.userId!, notifId: n }))];
          set({ notifReads, readNotifs: notifReads.map((r) => r.notifId), version: s.version + 1 });
          void api.cmd('notifications.read', { ids: fresh }).catch(() => undefined);
        },
        resetDemo: async () => {
          await api.resetDemo();
          await load();
        },
        passwordChanged: () => set({ mustChangePassword: false }),

        setActiveRole: (r) => set({ activeRole: r }),
        setViewAs: (viewAsId) => set({ viewAsId }),
        setTheme: (theme) => set({ theme }),
        setOnline: (online) => set({ online }),
      };
    },
    {
      name: 'paa-farm-ui-v1',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      // Chỉ nhớ tuỳ chọn giao diện; dữ liệu luôn lấy mới từ máy chủ.
      partialize: (s) => ({ theme: s.theme, activeRole: s.activeRole, userId: s.userId }) as Partial<AppState>,
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<AppState>), status: 'boot' }),
    },
  ),
);

// ===== Hooks =====
export function useSessionUser(): User | undefined {
  const userId = useApp((s) => s.userId);
  const users = useApp((s) => s.users);
  return users.find((u) => u.id === userId);
}

/** Người dùng hiệu lực = người đang "Xem thử như …" nếu có, ngược lại là người đăng nhập. */
export function useEffectiveUser(): User | undefined {
  const userId = useApp((s) => s.viewAsId ?? s.userId);
  const users = useApp((s) => s.users);
  return users.find((u) => u.id === userId);
}

/** Quyền hiệu lực của người đang dùng: quyền gốc + mảng việc đang được ủy quyền (giống máy chủ). */
export function usePerms(): PermissionSet | undefined {
  const id = useApp((s) => s.viewAsId ?? s.userId);
  const base = useApp((s) => (id ? s.perms[id] : undefined));
  const delegations = useApp((s) => s.delegations);
  return useMemo(() => (id ? withDelegations(base, delegations, id, TODAY_ISO) : base), [id, base, delegations]);
}

export function useActiveRole(): Role | null {
  const viewAs = useApp((s) => s.viewAsId);
  const role = useApp((s) => s.activeRole);
  const users = useApp((s) => s.users);
  if (viewAs) return users.find((u) => u.id === viewAs)?.roles[0] ?? null;
  return role;
}

export type { Animal, HerdMovement, FeedCheck, MorningRound, VetSchedule, MedicalCase, Fertilizing, Inspection, HarvestLog, Plot, Item, StockLot, ToolLoan, StockTxn, FuelCount, CashEntry, WorkReport, Task, ReportSchedule, Approval };
