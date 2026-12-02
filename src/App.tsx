import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp, usePerms, useSessionUser } from '@/store/app';
import { canDo, type Level, type ModuleKey } from '@/lib/permissions';
import { AppShell } from '@/components/shell';
import { Lightbox, Toaster } from '@/components/overlay';
import { NoAccess } from '@/screens/common/NoAccess';
import Login from '@/screens/common/Login';
import Splash from '@/screens/common/Splash';

// Lazy-load each module bundle (keeps first paint small on slow farm networks).
function lz<T>(loader: () => Promise<T>, name: keyof T) {
  return lazy(() => loader().then((m) => ({ default: m[name] as unknown as ComponentType })));
}
const common = () => import('@/screens/common');
const farm = () => import('@/screens/farm');
const herd = () => import('@/screens/herd');
const vet = () => import('@/screens/vet');
const feed = () => import('@/screens/feed');
const crop = () => import('@/screens/crop');
const wh = () => import('@/screens/warehouse');
const acc = () => import('@/screens/accounting');
const cash = () => import('@/screens/cash');
const work = () => import('@/screens/work');
const rep = () => import('@/screens/reports');
const trade = () => import('@/screens/trade');
const adm = () => import('@/screens/admin');
const scan = () => import('@/screens/scan');
const cat = () => import('@/screens/catalog');
const pur = () => import('@/screens/purchase');
const mix = () => import('@/screens/mix');
const team = () => import('@/screens/team');
const CatalogSection = lazy(() => cat().then((m) => ({ default: m.CatalogSection })));

const S = {
  Home: lz(common, 'Home'), RoleSelect: lz(common, 'RoleSelect'), Notifications: lz(common, 'Notifications'), Todo: lz(common, 'Todo'),
  Profile: lz(common, 'Profile'), ChangePassword: lazy(() => common().then((m) => ({ default: m.ChangePasswordForm }))), Scan: lz(scan, 'Scan'), QrLabels: lazy(() => scan().then((m) => ({ default: m.QrLabels }))), Modules: lz(common, 'ModuleGrid'), Hub: lz(common, 'ModuleHub'), Dept: lz(common, 'DeptHub'), NotFound: lz(common, 'NotFound'),
  B01: lz(farm, 'FarmDashboard'), B02: lz(farm, 'Norms'), B03: lz(farm, 'Approvals'), B04: lz(farm, 'ApprovalDetail'), B05: lz(farm, 'Alerts'),
  C01: lz(herd, 'HerdOverview'), C02: lz(herd, 'PenMap'), C03: lz(herd, 'PenDetail'), C04: lz(herd, 'AnimalList'), C05: lz(herd, 'AnimalProfile'), C06: lz(herd, 'Intake'),
  C07: lz(herd, 'Movement'), C08: lz(herd, 'DeathReport'), C09: lz(herd, 'SaleRequest'),
  D01: lz(vet, 'VetDashboard'), D10: lz(vet, 'MorningRoundScreen'), D02: lz(vet, 'VetSchedule'), D04L: lz(vet, 'CaseList'), D04N: lz(vet, 'CaseNew'), D04: lz(vet, 'CaseDetail'), D05: lz(vet, 'Withdrawal'),
  E01: lz(feed, 'FeedOverview'), E04: lz(feed, 'Feeding'), E05: lz(mix, 'MixList'), E06: lz(mix, 'MixNew'), E05D: lz(mix, 'MixDetail'),
  F01: lz(crop, 'PlotMap'), F02: lz(crop, 'PlotDetail'), F07: lz(crop, 'Inspect'), F05: lz(crop, 'Harvest'), F04: lz(crop, 'Fert'), F06: lz(crop, 'SlipDetail'), F08: lz(crop, 'HarvestPlan'), F09: lz(crop, 'Yield'),
  G01: lz(wh, 'WarehouseOverview'), G02: lz(wh, 'WarehouseDetail'), G03: lz(wh, 'ItemCard'), G04: lz(wh, 'TxnNew'), G04L: lz(wh, 'TxnList'), G04D: lz(wh, 'TxnDetail'),
  G06: lz(wh, 'StockCount'), G07: lz(wh, 'WarehouseReport'), G08: lz(wh, 'Lots'), G09: lz(wh, 'Loans'), G10: lz(wh, 'FuelScreen'),
  M01: lz(pur, 'PurchaseList'), M01N: lz(pur, 'PurchaseNew'), M02: lz(pur, 'PurchaseDetail'),
  H01: lz(acc, 'CostDashboard'), H03: lz(acc, 'AttendanceScreen'), H04: lz(acc, 'Assets'), H05: lz(acc, 'SharedCosts'), H06: lz(acc, 'Costing'),
  H07: lz(cash, 'CashNew'), H08: lz(cash, 'CashBook'),
  K01: lz(work, 'ReportNew'), K02: lz(work, 'ReportFeed'), K03: lz(work, 'ReportDetail'), K04: lz(work, 'Tasks'), K04N: lz(work, 'TaskNew'), K05: lz(work, 'Issues'), K06: lz(team, 'Routines'), K07: lz(team, 'Team'), K08: lz(team, 'DelegationScreen'),
  L01: lz(rep, 'ExecDashboard'), L02: lz(rep, 'Library'), L03: lz(rep, 'ReportView'), L04: lz(rep, 'Schedules'),
  I01: lz(adm, 'Users'), I01N: lz(adm, 'UserNew'), I02: lz(cat, 'Catalog'), I04: lz(trade, 'TradeBook'), I03: lz(adm, 'PermissionEditor'),
};

function Guard({ mod, level = 'view', any, children }: { mod: ModuleKey; level?: Level; any?: Level[]; children: ReactNode }) {
  const p = usePerms();
  const ok = any ? any.some((l) => canDo(p, mod, l)) : canDo(p, mod, level);
  return ok ? <>{children}</> : <NoAccess mod={mod} />;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const status = useApp((s) => s.status);
  const mustChange = useApp((s) => s.mustChangePassword);
  const loc = useLocation();
  if (status === 'boot' || status === 'loading') return <Splash />;
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (mustChange) return <ForcePassword />;
  return <>{children}</>;
}

/** Đăng nhập bằng mật khẩu tạm → bắt buộc đổi trước khi dùng. */
function ForcePassword() {
  const user = useSessionUser();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-[400px] space-y-5">
        <div className="text-center"><h1 className="text-h1">Xin chào {user?.name}</h1><p className="text-muted">Đặt mật khẩu mới cho tài khoản <b>{user?.username}</b></p></div>
        <Suspense fallback={<Loading />}><S.ChangePassword onDone={() => undefined} forced /></Suspense>
      </div>
    </div>
  );
}

/** Khởi động phiên + đồng bộ: hỏi máy chủ mỗi 30 giây (khi đang mở app) và khi quay lại app / có mạng lại. */
function useLiveSync() {
  useEffect(() => {
    const st = useApp.getState();
    void st.init();
    const refresh = () => {
      if (document.visibilityState === 'visible') void useApp.getState().refresh({ ifChanged: true });
    };
    const onOnline = () => {
      useApp.getState().setOnline(true);
      refresh();
    };
    const onOffline = () => useApp.getState().setOnline(false);
    const t = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
}

function Loading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center" role="status" aria-label="Đang tải">
      <span className="size-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
    </div>
  );
}

const g = (mod: ModuleKey, el: ReactNode, level: Level = 'view', any?: Level[]) => <Guard mod={mod} level={level} any={any}>{el}</Guard>;

function AppRoutes() {
  return (
    <AppShell>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<S.Home />} />
          <Route path="/role" element={<S.RoleSelect />} />
          <Route path="/notifications" element={<S.Notifications />} />
          <Route path="/todo" element={<S.Todo />} />
          <Route path="/me" element={<S.Profile />} />
          <Route path="/scan" element={g('herd', <S.Scan />, 'view', ['view'])} />
          <Route path="/herd/qr" element={g('herd', <S.QrLabels />)} />
          <Route path="/warehouse/qr" element={g('warehouse', <S.QrLabels initial="item" />)} />
          <Route path="/warehouse/tanks" element={g('warehouse', <CatalogSection tab="tanks" title="Bồn dầu & barem" back="/warehouse/fuel" />)} />
          <Route path="/warehouse/items" element={g('warehouse', <CatalogSection tab="items" title="Danh mục mặt hàng" back="/warehouse" />)} />
          <Route path="/feed/rations/edit" element={g('feed', <CatalogSection tab="rations" title="Sửa chế độ ăn" back="/feed" />)} />
          <Route path="/modules" element={<S.Modules />} />
          <Route path="/hub/:mod" element={<S.Hub />} />
          <Route path="/d/:dept" element={<S.Dept />} />
          <Route path="/purchase" element={g('work', <S.M01 />, 'view', ['create', 'view'])} />
          <Route path="/purchase/new" element={g('work', <S.M01N />, 'create')} />
          <Route path="/purchase/:id" element={g('work', <S.M02 />, 'view', ['create', 'view'])} />

          <Route path="/farm" element={g('farm', <S.B01 />)} />
          <Route path="/farm/norms" element={g('farm', <S.B02 />)} />
          <Route path="/farm/approvals" element={g('farm', <S.B03 />, 'approve')} />
          <Route path="/farm/approvals/:id" element={<S.B04 />} />
          <Route path="/farm/alerts" element={g('farm', <S.B05 />)} />

          <Route path="/herd" element={g('herd', <S.C01 />)} />
          <Route path="/herd/pens" element={g('herd', <S.C02 />)} />
          <Route path="/herd/pens/:id" element={g('herd', <S.C03 />)} />
          <Route path="/herd/animals" element={g('herd', <S.C04 />)} />
          <Route path="/herd/animals/:id" element={g('herd', <S.C05 />)} />
          <Route path="/herd/intake" element={g('herd', <S.C06 />, 'create')} />
          <Route path="/herd/movement" element={g('herd', <S.C07 />)} />
          <Route path="/herd/death" element={g('herd', <S.C08 />, 'create')} />
          <Route path="/herd/sale" element={g('herd', <S.C09 />, 'create')} />

          <Route path="/vet" element={g('vet', <S.D01 />)} />
          <Route path="/vet/round" element={g('vet', <S.D10 />)} />
          <Route path="/vet/schedule" element={g('vet', <S.D02 />)} />
          <Route path="/vet/cases" element={g('vet', <S.D04L />)} />
          <Route path="/vet/case/new" element={g('vet', <S.D04N />, 'create')} />
          <Route path="/vet/cases/:id" element={g('vet', <S.D04 />)} />
          <Route path="/vet/withdrawal" element={g('vet', <S.D05 />)} />

          <Route path="/feed" element={g('feed', <S.E01 />, 'view', ['view', 'create'])} />
          <Route path="/feed/today" element={g('feed', <S.E04 />, 'view', ['view', 'create'])} />
          <Route path="/feed/mix" element={g('feed', <S.E05 />, 'view', ['view', 'create'])} />
          <Route path="/feed/mix/new" element={g('feed', <S.E06 />, 'create')} />
          <Route path="/feed/mix/recipes" element={g('feed', <CatalogSection tab="mixes" title="Công thức phối trộn" />)} />
          <Route path="/feed/mix/:id" element={g('feed', <S.E05D />, 'view', ['view', 'create'])} />

          <Route path="/crop" element={g('crop', <S.F01 />, 'view', ['view', 'create', 'confirm'])} />
          <Route path="/crop/plots/:id" element={g('crop', <S.F02 />, 'view', ['view', 'create', 'confirm'])} />
          <Route path="/crop/inspect" element={g('crop', <S.F07 />, 'view', ['view', 'create'])} />
          <Route path="/crop/harvest" element={g('crop', <S.F05 />, 'view', ['view', 'create', 'confirm'])} />
          <Route path="/crop/fert" element={g('crop', <S.F04 />, 'view', ['view', 'create'])} />
          <Route path="/crop/slip/:id" element={g('crop', <S.F06 />, 'view', ['view', 'create'])} />
          <Route path="/crop/plan" element={g('crop', <S.F08 />, 'view', ['view', 'create'])} />
          <Route path="/crop/yield" element={g('crop', <S.F09 />, 'view', ['view', 'create'])} />

          <Route path="/warehouse" element={g('warehouse', <S.G01 />)} />
          <Route path="/warehouse/txns" element={g('warehouse', <S.G04L />)} />
          <Route path="/warehouse/txn/new" element={g('warehouse', <S.G04 />, 'create')} />
          <Route path="/warehouse/txn/:id" element={g('warehouse', <S.G04D />, 'view', ['view', 'confirm'])} />
          <Route path="/warehouse/count" element={g('warehouse', <S.G06 />, 'create')} />
          <Route path="/warehouse/report" element={g('warehouse', <S.G07 />)} />
          <Route path="/warehouse/lots" element={g('warehouse', <S.G08 />)} />
          <Route path="/warehouse/loans" element={g('warehouse', <S.G09 />)} />
          <Route path="/warehouse/fuel" element={g('warehouse', <S.G10 />)} />
          <Route path="/warehouse/purchase" element={<Navigate to="/purchase" replace />} />
          <Route path="/warehouse/purchase/new" element={<Navigate to="/purchase/new" replace />} />
          <Route path="/warehouse/item/:id" element={g('warehouse', <S.G03 />)} />
          <Route path="/warehouse/:code" element={g('warehouse', <S.G02 />)} />

          <Route path="/accounting" element={g('accounting', <S.H01 />)} />
          <Route path="/accounting/expense/new" element={<Navigate to="/cash/new" replace />} />
          <Route path="/accounting/attendance" element={<S.H03 />} />
          <Route path="/accounting/assets" element={g('accounting', <S.H04 />)} />
          <Route path="/accounting/shared" element={g('accounting', <S.H05 />)} />
          <Route path="/accounting/costing" element={g('accounting', <S.H06 />)} />

          <Route path="/cash" element={<Navigate to="/cash/book" replace />} />
          <Route path="/cash/new" element={g('cash', <S.H07 />, 'create')} />
          <Route path="/cash/book" element={g('cash', <S.H08 />, 'view')} />

          <Route path="/work" element={g('work', <S.K02 />)} />
          <Route path="/work/new" element={g('work', <S.K01 />, 'create')} />
          <Route path="/work/tasks" element={g('work', <S.K04 />)} />
          <Route path="/work/tasks/new" element={g('work', <S.K04N />)} />
          <Route path="/work/routines" element={g('work', <S.K06 />)} />
          <Route path="/work/team" element={g('work', <S.K07 />)} />
          <Route path="/work/delegation" element={g('work', <S.K08 />)} />
          <Route path="/work/issues" element={g('work', <S.K05 />)} />
          <Route path="/work/:id" element={g('work', <S.K03 />)} />

          <Route path="/reports" element={g('reports', <S.L01 />)} />
          <Route path="/reports/library" element={g('reports', <S.L02 />)} />
          <Route path="/reports/view/:key" element={g('reports', <S.L03 />)} />
          <Route path="/reports/schedules" element={g('reports', <S.L04 />)} />

          <Route path="/admin" element={g('admin', <S.I01 />)} />
          <Route path="/admin/users/new" element={g('admin', <S.I01N />, 'edit')} />
          <Route path="/admin/users/:id/perms" element={g('admin', <S.I03 />, 'edit')} />
          <Route path="/admin/catalog" element={g('admin', <S.I02 />)} />
          <Route path="/admin/trades" element={g('admin', <S.I04 />)} />

          <Route path="*" element={<S.NotFound />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  useLiveSync();
  return (
    <HashRouter>
      <Routes>
        <Route path="/splash" element={<Splash auto />} />
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={<RequireAuth><AppRoutes /></RequireAuth>} />
      </Routes>
      <Toaster />
      <Lightbox />
    </HashRouter>
  );
}
