import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, CheckCheck, Sparkles, Send, ThumbsUp, MessageCircle, Forward, TriangleAlert, Bell, Plus, Check, Camera, Repeat, ListChecks, CircleCheck, Clock, User, Trash2, Link2, ShieldCheck } from 'lucide-react';
import { useApp, useEffectiveUser, usePerms, type WorkReport, type Task } from '@/store/app';
import { ISSUE_LEVEL_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPES, type IssueLevel, type IssueStatus } from '@/mock/work';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, fmtLongDate, fmtTime, fmtDM, ago, num, addDays, isoDate } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Avatar, Badge, Button, Callout, Card, Chip, ChipGroup, EmptyState, Field, Input, ListCard, ListItem, MultiChips, Segmented, Select, Tabs, Textarea, ToggleRow, Checkbox, Progress } from '@/components/ui';
import { PhotoPicker, PhotoTile, Sheet, photoUrls, type Photo, PhotoStrip } from '@/components/overlay';
import { uploadPhoto } from '@/lib/api';
import { toast } from '@/store/toast';
import { DictateButton, appendText, canDictate } from '@/components/dictate';
import { PeoplePicker } from '@/components/people';
import { AREAS, mayReview, reporterIds, teamOf } from '@/domain/org';
import { STAFF } from '@/mock/users';
import { FEED_WORKERS } from '@/mock/feed';
import { ReviewSheet, useAssignable } from '@/screens/team';

const LEVEL_TONE: Record<IssueLevel, 'gray' | 'yellow' | 'red'> = { thap: 'gray', can_xu_ly: 'yellow', khan_cap: 'red' };
const STATUS_TONE: Record<IssueStatus, 'blue' | 'yellow' | 'green'> = { moi: 'blue', dang_xu_ly: 'yellow', da_xong: 'green' };

function useUsers() {
  return useApp((s) => s.users);
}

/** Auto-summary of what the user recorded in the app today (K01 "Thêm tự động"). */
function useAutoSummary(userId?: string) {
  const s = useApp();
  return useMemo(() => {
    if (!userId) return [];
    const out: string[] = [];
    const feeds = s.feedChecks.filter((f) => f.date === TODAY_ISO && f.by === userId);
    for (const sh of ['sang', 'chieu'] as const) {
      const xs = feeds.filter((f) => f.shift === sh);
      if (xs.length) out.push(`Cho ăn ${sh === 'sang' ? 'sáng' : 'chiều'}: ${xs.length} khu (${sum(xs, (f) => f.photos.length)} ảnh)`);
    }
    const rounds = s.rounds.filter((r) => r.date === TODAY_ISO && r.by === userId);
    if (rounds.length) out.push(`Đánh giá đàn sáng: ${rounds.length} khu${rounds.some((r) => r.flagged.length) ? `, theo dõi ${rounds.flatMap((r) => r.flagged.map((f) => f.tag)).join(', ')}` : ''}`);
    const mv = s.movements.filter((m) => m.date === TODAY_ISO && m.createdBy === userId);
    if (mv.length) out.push(`Biến động đàn: ${mv.map((m) => `${m.animalIds.length} con (${m.reason ?? m.type})`).join('; ')}`);
    const insp = s.inspections.filter((i) => i.date === TODAY_ISO && i.by === userId);
    if (insp.length) out.push(`Kiểm tra vùng: ${insp.map((i) => `${i.plotId}${i.workers ? ` (${i.workers} nhân công)` : ''}`).join(', ')}`);
    const hv = s.harvests.filter((h) => h.date === TODAY_ISO && h.by === userId);
    const cut = sum(hv.filter((h) => h.kind === 'cat'), (h) => h.kg);
    if (cut) out.push(`Cắt & cân ${num(cut)} kg cỏ`);
    const tx = s.txns.filter((t) => t.date === TODAY_ISO && t.createdBy === userId);
    if (tx.length) out.push(`Phiếu kho: ${tx.map((t) => t.id).join(', ')}`);
    const fc = s.fuelCounts.filter((c) => c.date === TODAY_ISO && c.by === userId);
    if (fc.length) out.push(`Đo mức dầu ${fc.length} lần`);
    const ca = s.cash.filter((c) => c.date === TODAY_ISO && c.createdBy === userId);
    if (ca.length) out.push(`Thu/chi: ${ca.length} phiếu, ${num(sum(ca, (c) => c.amountLAK))} ₭`);
    const med = s.medical.filter((m) => m.date === TODAY_ISO && m.vet === userId);
    if (med.length) out.push(`Ca bệnh mới: ${med.length}`);
    const ap = s.approvals.filter((a) => a.at.startsWith(TODAY_ISO) && a.requestedBy === userId);
    if (ap.length) out.push(`Đề nghị: ${ap.map((a) => a.title).join('; ')}`);
    const counts = s.counts.filter((c) => c.date === TODAY_ISO && c.by === userId);
    if (counts.length) out.push(`Kiểm kê kho ${counts.map((c) => c.wh).join(', ')}`);
    return out;
  }, [s, userId]);
}

// ===================== K01 — Gửi báo cáo =====================
export function ReportNew() {
  const s = useApp();
  const user = useEffectiveUser();
  const users = useUsers();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const auto = useAutoSummary(user?.id);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [hasIssue, setHasIssue] = useState(params.get('issue') === '1');
  const [level, setLevel] = useState<IssueLevel>('can_xu_ly');
  const [type, setType] = useState<(typeof ISSUE_TYPES)[number]>('Bò');
  const [desc, setDesc] = useState('');
  const [to, setTo] = useState('u-huna');
  const [added, setAdded] = useState(false);
  const ok = text.trim().length >= 3 && (!hasIssue || desc.trim().length >= 3);
  const submit = () => {
    if (!user) return;
    void s.run('work.report', { text: text.trim(), autoSummary: added ? auto : [], photos: photoUrls(photos), sendTo: to, issue: hasIssue ? { level, type, desc: desc.trim() } : undefined },
      { toast: hasIssue && level === 'khan_cap' ? 'Đã gửi · thông báo khẩn ✓' : 'Đã gửi báo cáo ✓' }).then((r) => r && navigate(canDo(s.perms[user.id], 'work', 'view') ? '/work' : '/'));
  };
  return (
    <Page title="Báo cáo công việc" subtitle={`${user?.name} · ${fmtLongDate(TODAY)}`} back id="K01" bar={<Button block size="lg" icon={Send} disabled={!ok} onClick={submit}>GỬI</Button>}>
      <Field label="Hôm nay đã làm" required aside={<DictateButton onText={(t) => setText((x) => appendText(x, t))} />}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={canDictate() ? 'Gõ vài dòng hoặc bấm “Nói để ghi”' : 'Gõ vài dòng (có thể bấm micro trên bàn phím để nói)'} className="min-h-[120px]" autoFocus />
      </Field>
      {auto.length > 0 && (
        <Card className={cn('p-4', added && 'border-brand-600 bg-brand-50')}>
          <button type="button" onClick={() => { if (!added) setText((t) => (t ? t + '\n' : '') + auto.map((x) => `• ${x}`).join('\n')); setAdded(true); }} disabled={added} className="flex w-full items-center gap-2 text-left">
            <Sparkles className="size-5 text-accent" />
            <span className="flex-1 font-semibold">{added ? 'Đã thêm việc ghi trong app' : `Thêm tự động việc đã ghi trong app hôm nay (${auto.length})`}</span>
            {added && <Check className="size-5 text-success" />}
          </button>
          {!added && <ul className="mt-2 space-y-1 pl-7 text-[14px] text-muted">{auto.map((x) => <li key={x}>• {x}</li>)}</ul>}
        </Card>
      )}
      <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh (tùy chọn)" />
      <Card className="px-4">
        <ToggleRow label={<span className="flex items-center gap-2 font-semibold"><TriangleAlert className="size-5 text-warning" />Có vấn đề?</span>} hint="Tùy chọn" checked={hasIssue} onChange={setHasIssue} />
        {hasIssue && (
          <div className="space-y-3 pb-4">
            <Field label="Mức"><ChipGroup value={level} onChange={setLevel} options={(Object.keys(ISSUE_LEVEL_LABEL) as IssueLevel[]).map((k) => ({ value: k, label: ISSUE_LEVEL_LABEL[k] }))} /></Field>
            {level === 'khan_cap' && <Callout tone="bad" icon={Bell}>Gửi thông báo khẩn ngay cho Huna và người phụ trách liên quan.</Callout>}
            <Field label="Loại"><ChipGroup value={type} onChange={setType} options={ISSUE_TYPES.map((x) => ({ value: x, label: x }))} /></Field>
            <Field label="Mô tả" required><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="vd Bò ô B3 bỏ ăn từ sáng" className="min-h-[72px]" /></Field>
          </div>
        )}
      </Card>
      <Field label="Gửi tới"><Select value={to} onChange={setTo} options={users.filter((u) => !u.deleted && u.active && u.roles.some((r) => r === 'OWNER' || r === 'FARM_MGR' || r === 'VET')).map((u) => ({ value: u.id, label: u.name }))} /></Field>
      <p className="text-caption text-muted">Có thể gửi nhiều lần trong ngày. 17:00 app nhắc ai chưa gửi báo cáo ngày.</p>
    </Page>
  );
}

// ===================== K02 — Bảng tin báo cáo =====================
function ReportCard({ r, compact }: { r: WorkReport; compact?: boolean }) {
  const s = useApp();
  const users = useUsers();
  const u = users.find((x) => x.id === r.userId);
  const me = s.viewAsId ?? s.userId ?? '';
  const p = usePerms();
  const navigate = useNavigate();
  const seen = r.seenBy.includes(me);
  const own = r.userId === me;
  return (
    <Card className="overflow-hidden">
      <Link to={`/work/${r.id}`} className="block p-4">
        <div className="flex items-center gap-3">
          <Avatar name={u?.name ?? '?'} color={u?.color} photo={u?.avatar} size={40} />
          <div className="min-w-0 flex-1"><p className="font-bold">{u?.name}</p><p className="text-caption text-muted">{fmtTime(r.at)} · {r.date === TODAY_ISO ? 'hôm nay' : fmtDM(r.date)}</p></div>
          {r.issue && <Badge tone={LEVEL_TONE[r.issue.level]} icon={TriangleAlert}>{ISSUE_LEVEL_LABEL[r.issue.level]} · {r.issue.type}</Badge>}
        </div>
        <p className={cn('mt-2 whitespace-pre-line text-[15px] text-ink', compact && 'line-clamp-3')}>{r.text}</p>
        {r.photos.length > 0 && <PhotoStrip urls={r.photos} at={r.at} size={compact ? 112 : 128} className="mt-3" />}
        {r.issue && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[14px] text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">⚠ {r.issue.desc} · <b>{ISSUE_STATUS_LABEL[r.issue.status]}</b></p>}
      </Link>
      {own && r.seenBy.length > 0 && <p className="flex items-center gap-1.5 border-t border-line px-4 py-2 text-caption text-muted"><Eye className="size-4" />Đã xem: {r.seenBy.map((x) => users.find((u) => u.id === x)?.name ?? x).join(', ')}</p>}
      <div className="grid grid-cols-3 border-t border-line">
        {own ? (
          <span className="flex h-12 items-center justify-center gap-1.5 text-[14px] font-semibold text-muted"><Eye className="size-5" />{r.seenBy.length ? `${r.seenBy.length} đã xem` : 'Chưa ai xem'}</span>
        ) : (
          <button type="button" aria-pressed={seen} onClick={() => void s.run('work.seen', { reportId: r.id, seen: !seen }, { toast: seen ? 'Đã bỏ đánh dấu xem' : 'Đã đánh dấu đã xem ✓' })} className={cn('m-1.5 flex h-10 items-center justify-center gap-1.5 rounded-[10px] text-[14px] font-semibold transition', seen ? 'bg-brand-50 text-brand-700 dark:bg-brand-600/15 dark:text-brand-600' : 'text-ink-2 hover:bg-surface-2')}>
            {seen ? <CheckCheck className="size-5" /> : <ThumbsUp className="size-5" />}{seen ? 'Đã xem' : 'Đánh dấu đã xem'}
          </button>
        )}
        <button type="button" onClick={() => navigate(`/work/${r.id}`)} className="flex h-12 items-center justify-center gap-1.5 text-[14px] font-semibold text-muted"><MessageCircle className="size-5" />{r.comments.length || ''}</button>
        {canDo(p, 'work', 'approve') ? <button type="button" onClick={() => navigate(`/work/tasks/new?from=${r.id}`)} className="flex h-12 items-center justify-center gap-1.5 text-[14px] font-semibold text-muted"><Forward className="size-5" />Giao việc</button> : <span />}
      </div>
    </Card>
  );
}

export function ReportFeed() {
  const s = useApp();
  const p = usePerms();
  const users = useUsers();
  const me = s.viewAsId ?? s.userId;
  const manager = canDo(p, 'work', 'approve');
  const [f, setF] = useState<'all' | 'issue' | 'unsent'>('all');
  const [period, setPeriod] = useState<'day' | 'week'>('day');
  const [who, setWho] = useState('all');
  const pool = s.reports.filter((r) => (manager ? true : r.userId === me)).filter((r) => (period === 'day' ? r.date === TODAY_ISO : r.date >= isoDate(addDays(TODAY, -7)))).filter((r) => who === 'all' || r.userId === who);
  const sentToday = new Set(s.reports.filter((r) => r.date === TODAY_ISO).map((r) => r.userId));
  const reporters = reporterIds(users);
  const unsent = reporters.filter((id) => !sentToday.has(id));
  const openIssues = s.reports.filter((r) => r.issue && r.issue.status !== 'da_xong').length;
  const list = f === 'issue' ? pool.filter((r) => r.issue) : pool;
  return (
    <Page title={manager ? 'Báo cáo hôm nay' : 'Báo cáo của tôi'} subtitle={manager ? `Đã gửi ${reporters.length - unsent.length}/${reporters.length} · Vấn đề mở ${openIssues}` : undefined} back id="K02" actions={<Link to="/work/new"><Button size="sm" variant="secondary" icon={Plus}>Gửi</Button></Link>}>
      {manager && <ChipGroup scroll value={f} onChange={setF} options={[{ value: 'all', label: 'Tất cả' }, { value: 'issue', label: 'Có vấn đề', count: pool.filter((r) => r.issue).length }, { value: 'unsent', label: 'Chưa gửi', count: unsent.length }]} />}
      <div className={cn('grid items-center gap-2', manager ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:grid-cols-[220px_200px_auto] sm:justify-start' : 'max-w-[260px]')}>
        <Segmented value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Hôm nay' }, { value: 'week', label: '7 ngày' }]} />
        {manager && <Select label="Theo người" value={who} onChange={setWho} options={[{ value: 'all', label: 'Mọi người' }, ...reporters.map((id) => ({ value: id, label: users.find((u) => u.id === id)?.name ?? id }))]} />}
        {manager && <Link to="/work/issues" aria-label="Danh sách vấn đề"><Button variant="outline" icon={TriangleAlert} className="w-12 px-0! sm:w-auto sm:px-4!"><span className="hidden sm:inline">Vấn đề</span></Button></Link>}
      </div>
      {f === 'unsent' || (manager && f === 'all' && unsent.length > 0) ? (
        <ListCard>
          {unsent.map((id) => { const u = users.find((x) => x.id === id)!; return <ListItem key={id} leading={<Avatar name={u.name} color={u.color} photo={u.avatar} />} title={<span>{u.name} · <span className="font-normal text-muted">chưa gửi</span></span>} right={<Button size="sm" variant="secondary" icon={Bell} onClick={() => void s.run('work.remind', { userId: id }, { toast: `Đã nhắc ${u.name}` })}>Nhắc</Button>} />; })}
        </ListCard>
      ) : null}
      {f !== 'unsent' && (list.length ? <div className="grid gap-3 lg:grid-cols-2">{list.map((r) => <ReportCard key={r.id} r={r} compact />)}</div> : <EmptyState icon={MessageCircle} title="Chưa có báo cáo" action={<Link to="/work/new"><Button>Gửi báo cáo</Button></Link>} />)}
    </Page>
  );
}

// ===================== K03 — Chi tiết báo cáo / vấn đề =====================
export function ReportDetail() {
  const { id } = useParams();
  const s = useApp();
  const p = usePerms();
  const users = useUsers();
  const r = s.reports.find((x) => x.id === id);
  const [msg, setMsg] = useState('');
  const [cPhotos, setCPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const me = s.viewAsId ?? s.userId ?? '';
  // Người nhận mở báo cáo → tự ghi "đã xem" (người gửi thấy ai đã xem).
  const autoSeen = !!r && r.userId !== me && !r.seenBy.includes(me) && !s.viewAsId;
  useEffect(() => { if (autoSeen && r) void s.run('work.seen', { reportId: r.id, seen: true }); }, [autoSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Page title="Không tìm thấy" back><EmptyState icon={MessageCircle} title="Báo cáo không tồn tại" /></Page>;
  const send = () => void s.run('work.comment', { reportId: r.id, text: msg.trim(), photos: cPhotos }).then((x) => { if (x) { setMsg(''); setCPhotos([]); } });
  const attach = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, 6 - cPhotos.length);
    if (!list.length) return;
    setUploading(true);
    try {
      for (const f of list) { const url = await uploadPhoto(f); setCPhotos((x) => [...x, url]); }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Tải ảnh thất bại');
    } finally {
      setUploading(false);
    }
  };
  const manager = canDo(p, 'work', 'approve');
  return (
    <Page title="Chi tiết báo cáo" back id="K03" bar={
      <form className="w-full space-y-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim() || cPhotos.length) send(); }}>
        {(cPhotos.length > 0 || uploading) && (
          <div className="flex gap-2 overflow-x-auto">
            {cPhotos.map((u) => <PhotoTile key={u} size={56} photo={{ id: u, label: 'Ảnh', url: u }} onRemove={() => setCPhotos((x) => x.filter((y) => y !== u))} />)}
            {uploading && <span className="grid size-14 place-items-center rounded-[12px] border border-line"><span className="size-6 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-600" /></span>}
          </div>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="w-12 px-0!" aria-label="Gửi ảnh" disabled={uploading || cPhotos.length >= 6} onClick={() => fileRef.current?.click()}><Camera className="size-5" /></Button>
          <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Bình luận…" className="flex-1" />
          <Button type="submit" disabled={(!msg.trim() && !cPhotos.length) || uploading} className="w-12 px-0!" aria-label="Gửi"><Send className="size-5" /></Button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden data-photo-input="comment" onChange={(e) => { void attach(e.target.files); e.target.value = ''; }} />
        </div>
      </form>
    }>
      <ReportCard r={r} />
      {r.autoSummary.length > 0 && <Card className="p-4"><p className="flex items-center gap-1.5 text-[14px] font-semibold text-muted"><Sparkles className="size-4" />Việc ghi trong app</p><ul className="mt-1 space-y-0.5 text-[15px]">{r.autoSummary.map((x) => <li key={x}>• {x}</li>)}</ul></Card>}
      {r.links && <div className="flex flex-wrap gap-2">{r.links.map((l) => <Link key={l.to} to={l.to}><Chip icon={Link2}>{l.label}</Chip></Link>)}</div>}
      {r.issue && (
        <Card className="space-y-3 p-4">
          <p className="font-semibold">Vấn đề · {r.issue.type}</p>
          <div className="flex items-center gap-1">
            {(['moi', 'dang_xu_ly', 'da_xong'] as IssueStatus[]).map((st, i) => (
              <button key={st} type="button" disabled={!manager && r.issue!.assigneeId !== me} onClick={() => void s.run('work.issue', { reportId: r.id, status: st }, { toast: `Vấn đề → ${ISSUE_STATUS_LABEL[st]}` })} className={cn('flex h-11 flex-1 items-center justify-center rounded-[10px] text-[14px] font-semibold', r.issue!.status === st ? 'bg-brand-600 text-white dark:text-black' : 'bg-surface-2 text-muted')}>{i + 1}. {ISSUE_STATUS_LABEL[st]}</button>
            ))}
          </div>
          {manager && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Người xử lý"><Select value={r.issue.assigneeId ?? ''} onChange={(v) => void s.run('work.issue', { reportId: r.id, assigneeId: v })} options={[{ value: '', label: 'Chưa giao' }, ...users.filter((u) => !u.deleted && u.active).map((u) => ({ value: u.id, label: u.name }))]} /></Field>
              <Field label="Hạn xử lý"><Input type="date" value={r.issue.due ?? ''} onChange={(e) => void s.run('work.issue', { reportId: r.id, due: e.target.value })} /></Field>
            </div>
          )}
        </Card>
      )}
      <section className="space-y-3">
        <h3 className="text-h2">Bình luận ({r.comments.length})</h3>
        {r.comments.map((c) => {
          const u = users.find((x) => x.id === c.userId);
          const mine = c.userId === me;
          return (
            <div key={c.id} className={cn('flex gap-2', mine && 'flex-row-reverse')}>
              <Avatar name={u?.name ?? '?'} color={u?.color} photo={u?.avatar} size={32} />
              <div className={cn('max-w-[80%] rounded-[16px] px-3.5 py-2', mine ? 'rounded-tr-sm bg-brand-600 text-white dark:text-black' : 'rounded-tl-sm bg-surface-2')}>
                {c.text && <p className="whitespace-pre-line text-[15px]">{c.text}</p>}
                {!!c.photos?.length && <PhotoStrip urls={c.photos} at={c.at} size={72} className="mt-1" />}
                <p className={cn('text-[11px]', mine ? 'text-white/70 dark:text-black/60' : 'text-muted')}>{u?.name} · {fmtTime(c.at)}</p>
              </div>
            </div>
          );
        })}
      </section>
    </Page>
  );
}

// ===================== K04 — Giao việc & theo dõi =====================
export function Tasks() {
  const s = useApp();
  const p = usePerms();
  const users = useUsers();
  const me = s.viewAsId ?? s.userId ?? '';
  const boss = canDo(p, 'work', 'approve');
  const team = new Set(teamOf(users, me).map((u) => u.id));
  const manager = boss || team.size > 0;
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'moi' | 'dang_lam' | 'xong'>('moi');
  const [who, setWho] = useState(params.get('who') ?? 'all');
  const focus = params.get('id');
  const [doneFor, setDoneFor] = useState<Task | null>(() => { const t = focus ? s.tasks.find((x) => x.id === focus) : undefined; return t && t.status !== 'xong' && t.assignees.includes(me) ? t : null; });
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [reply, setReply] = useState('');
  const [workers, setWorkers] = useState<string[]>([]);
  const [review, setReview] = useState<{ t: Task; ok: boolean } | null>(null);
  // Quản lý toàn trại thấy mọi việc; quản lý bộ phận thấy việc của mình + đội + việc mình giao.
  const pool = (boss ? s.tasks : s.tasks.filter((t) => t.assignees.includes(me) || t.createdBy === me || t.assignees.some((a) => team.has(a)))).filter((t) => who === 'all' || t.assignees.includes(who));
  const list = pool.filter((t) => (tab === 'xong' ? t.status === 'xong' : tab === 'dang_lam' ? t.status === 'dang_lam' : t.status === 'moi')).sort((a, b) => (tab === 'xong' ? (b.doneAt ?? '').localeCompare(a.doneAt ?? '') : a.due.localeCompare(b.due)));
  const toggleCheck = (t: Task, i: number) => void s.run('tasks.checklist', { id: t.id, index: i });
  const finish = (t: Task) => void s.run('tasks.status', { id: t.id, status: 'xong', photos: photoUrls(photos), note: reply.trim() || undefined, workers }, { toast: 'Đã báo xong ✓' }).then((r) => { if (r) { setDoneFor(null); setPhotos([]); setReply(''); setWorkers([]); } });
  const start = (t: Task) => void s.run('tasks.status', { id: t.id, status: 'dang_lam' }, { toast: 'Đã nhận việc' });
  const reopen = (t: Task) => void s.run('tasks.status', { id: t.id, status: 'dang_lam' }, { toast: 'Đã mở lại việc' });
  return (
    <Page title={manager ? 'Giao việc & theo dõi' : 'Việc được giao'} subtitle="Việc giao bất chợt · việc lặp lại xem ở Việc định kỳ" back id="K04" actions={manager ? <Link to="/work/tasks/new"><Button size="sm" variant="secondary" icon={Plus}>Giao việc</Button></Link> : undefined}>
      <Link to="/work/routines" className="flex items-center gap-2 rounded-[12px] border border-line bg-surface px-4 py-3 text-[15px] font-semibold text-ink-2 hover:bg-surface-2"><Repeat className="size-5 text-[#7C3AED]" /><span className="flex-1">Việc định kỳ hôm nay</span><span className="text-brand-600">Mở ›</span></Link>
      {manager && <Select label="Theo người" value={who} onChange={setWho} options={[{ value: 'all', label: 'Mọi người' }, ...users.filter((u) => !u.deleted && (boss || team.has(u.id) || u.id === me)).map((u) => ({ value: u.id, label: u.name }))]} />}
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'moi', label: 'Mới', count: pool.filter((t) => t.status === 'moi').length }, { value: 'dang_lam', label: 'Đang làm', count: pool.filter((t) => t.status === 'dang_lam').length }, { value: 'xong', label: 'Xong' }]} />
      {list.length ? (
        <div className="space-y-2.5">
          {list.map((t) => (
            <Card key={t.id} className="p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[14px] text-muted">
                    <span className={cn(t.due < TODAY_ISO && t.status !== 'xong' && 'font-semibold text-danger')}><Clock className="mr-0.5 inline size-3.5" />{fmtDM(t.due)}</span>
                    <span><User className="mr-0.5 inline size-3.5" />{t.assignees.map((a) => users.find((u) => u.id === a)?.name).join(', ')}</span>
                    {t.recurrence && <span><Repeat className="mr-0.5 inline size-3.5" />{t.recurrence}</span>}
                  </p>
                </div>
                {t.priority === 'cao' && <Badge tone="red">Ưu tiên</Badge>}
                {t.requirePhoto && t.status !== 'xong' && <Badge icon={Camera}>Nên có ảnh</Badge>}
                {t.status === 'xong' && <Badge tone="green" icon={Check}>Xong {t.doneAt ? fmtDM(t.doneAt) : ''}</Badge>}
                {t.review?.ok && <Badge tone="green" icon={ShieldCheck}>Đạt</Badge>}
              </div>
              {t.review && !t.review.ok && t.status !== 'xong' && <Callout tone="bad" className="mt-2" title={`${users.find((u) => u.id === t.review!.by)?.name ?? ''}: chưa đạt, làm lại`}>{t.review.note}</Callout>}
              {t.checklist.length > 0 && (
                <div className="mt-2">
                  <Progress value={t.checklist.filter((c) => c.done).length / t.checklist.length} height={6} />
                  {t.checklist.map((c, i) => <Checkbox key={i} checked={c.done} onChange={() => toggleCheck(t, i)} label={<span className={c.done ? 'text-muted line-through' : ''}>{c.text}</span>} />)}
                </div>
              )}
              {t.status === 'xong' && (t.doneNote || t.donePhotos?.length) ? (
                <div className="mt-3 space-y-2 rounded-[12px] bg-green-50 p-3 dark:bg-green-500/10">
                  <p className="flex items-center gap-2 text-[14px] font-semibold text-green-800 dark:text-green-300"><MessageCircle className="size-4" />{users.find((u) => u.id === t.doneBy)?.name ?? 'Người làm'} trả lời{t.doneAt ? ` · ${fmtTime(t.doneAt)} ${fmtDM(t.doneAt)}` : ''}</p>
                  {t.doneNote && <p className="whitespace-pre-line text-[15px] text-ink">{t.doneNote}</p>}
                  {!!t.doneWorkers?.length && <p className="text-[14px] text-muted"><User className="mr-1 inline size-3.5" />Người làm: {t.doneWorkers.join(', ')}</p>}
                  {!!t.donePhotos?.length && <PhotoStrip urls={t.donePhotos} at={t.doneAt} size={72} />}
                </div>
              ) : null}
              {t.status !== 'xong' && t.assignees.includes(me) && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {t.status === 'moi' ? <Button variant="outline" onClick={() => start(t)}>Nhận việc</Button> : <span className="self-center text-center text-caption font-semibold text-brand-600">Đang làm</span>}
                  <Button icon={Check} onClick={() => { setDoneFor(t); setPhotos([]); setReply(''); }}>Báo xong</Button>
                </div>
              )}
              {t.status === 'xong' && !t.review && mayReview(p, users, me, t.createdBy, t.doneBy) && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant="outline" className="border-danger text-danger" onClick={() => setReview({ t, ok: false })}>Chưa đạt</Button>
                  <Button icon={ShieldCheck} onClick={() => setReview({ t, ok: true })}>Đạt</Button>
                </div>
              )}
              {t.status === 'xong' && !t.review?.ok && (manager || t.assignees.includes(me)) && <Button size="sm" variant="ghost" className="mt-1" onClick={() => reopen(t)}>Mở lại</Button>}
              {t.link && <Link to={t.link} className="mt-1 block text-center text-[14px] font-semibold text-brand-600">Mở màn liên quan ›</Link>}
            </Card>
          ))}
        </div>
      ) : <EmptyState icon={ListChecks} title="Không có việc" />}
      <Sheet open={!!doneFor} onClose={() => setDoneFor(null)} title="Báo xong việc" footer={<Button block size="lg" icon={Send} onClick={() => doneFor && finish(doneFor)}>GỬI BÁO XONG</Button>}>
        <div className="space-y-4 pt-2">
          <p className="font-semibold">{doneFor?.title}</p>
          <Field label="Trả lời / ghi chú (nếu có)" aside={<DictateButton onText={(t) => setReply((x) => appendText(x, t))} />}>
            <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="vd Đã xong, còn thiếu 2 bao cám — mai bổ sung" className="min-h-[96px]" />
          </Field>
          <Field label="Người làm thực tế (nếu có người khác làm)"><PeoplePicker value={workers} onChange={setWorkers} options={[...new Set([...FEED_WORKERS, ...STAFF])]} /></Field>
          <PhotoPicker photos={photos} onChange={setPhotos} label={doneFor?.requirePhoto ? 'Ảnh kết quả (nên có)' : 'Ảnh kết quả'} />
          <p className="text-caption text-muted">Người giao việc nhận thông báo kèm câu trả lời và ảnh, rồi kiểm tra Đạt / Chưa đạt.</p>
        </div>
      </Sheet>
      {review && <ReviewSheet item={{ kind: 'task', t: review.t }} ok={review.ok} onClose={() => setReview(null)} />}
    </Page>
  );
}

export function TaskNew() {
  const s = useApp();
  const users = useUsers();
  const p = usePerms();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const me = s.viewAsId ?? s.userId ?? '';
  const people = useAssignable().filter((u) => u.id !== me);
  const from = s.reports.find((r) => r.id === params.get('from'));
  const preTo = params.get('to');
  const [title, setTitle] = useState(from?.issue ? `Xử lý: ${from.issue.desc}` : from ? `Theo dõi: ${from.text.slice(0, 60)}` : '');
  const [assignees, setAssignees] = useState<string[]>(from ? [from.userId] : preTo && people.some((u) => u.id === preTo) ? [preTo] : []);
  const [due, setDue] = useState(isoDate(addDays(TODAY, 1)));
  const [prio, setPrio] = useState<'thap' | 'tb' | 'cao'>(from?.issue?.level === 'khan_cap' ? 'cao' : 'tb');
  const [items, setItems] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [reqPhoto, setReqPhoto] = useState(true);
  const [area, setArea] = useState('');
  const areas = AREAS.filter((a) => canDo(p, a.module, 'view'));
  const save = () => {
    void s.run('tasks.add', { title, assignees, due, priority: prio, checklist: items, requirePhoto: reqPhoto, fromReportId: from?.id, area: area || undefined }, { toast: 'Đã giao việc ✓' })
      .then((r) => r && navigate('/work/tasks'));
  };
  if (!people.length) return <Page title="Giao việc" back id="K04"><EmptyState icon={User} title="Chưa có ai trong đội của bạn" text="Quản trị đặt “Cấp trên” cho tài khoản cấp dưới thì bạn giao việc được. Việc của mình thì thêm ở Việc định kỳ." /></Page>;
  return (
    <Page title="Giao việc" subtitle="Việc giao bất chợt (làm một lần)" back id="K04" bar={<Button block size="lg" disabled={!title.trim() || !assignees.length} onClick={save}>GIAO VIỆC</Button>}>
      {from && <Callout tone="info" icon={Forward}>Tạo từ báo cáo của <b>{users.find((u) => u.id === from.userId)?.name}</b> lúc {fmtTime(from.at)}.</Callout>}
      <Link to="/work/routines?new=1" className="flex items-center gap-2 rounded-[12px] border border-dashed border-line px-4 py-3 text-[15px] text-ink-2 hover:bg-surface-2"><Repeat className="size-5 text-[#7C3AED]" /><span className="flex-1">Việc lặp lại hằng ngày / tuần / tháng?</span><span className="font-semibold text-brand-600">Thêm việc định kỳ ›</span></Link>
      <Field label="Tiêu đề" required><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Người nhận" required hint={canDo(p, 'work', 'approve') ? undefined : 'Người trong đội của bạn'}><MultiChips value={assignees} onChange={setAssignees} options={people.map((u) => ({ value: u.id, label: u.name }))} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Hạn"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Ưu tiên"><Segmented value={prio} onChange={setPrio} options={[{ value: 'thap', label: 'Thấp' }, { value: 'tb', label: 'TB' }, { value: 'cao', label: 'Cao' }]} /></Field>
      </div>
      {areas.length > 0 && <Field label="Thuộc mảng việc (tuỳ chọn)"><Select value={area} onChange={setArea} options={[{ value: '', label: '— Không —' }, ...areas.map((a) => ({ value: a.key, label: a.label }))]} /></Field>}
      <Field label="Checklist con (tùy chọn)">
        <div className="space-y-2">
          {items.map((x, i) => <div key={i} className="flex items-center gap-2 rounded-[10px] bg-surface-2 px-3 py-2"><span className="flex-1">{x}</span><button type="button" aria-label="Xóa" onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 className="size-4 text-muted" /></button></div>)}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setItems([...items, draft.trim()]); setDraft(''); } }}><Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Thêm bước…" className="flex-1" /><Button type="submit" variant="secondary" icon={Plus} aria-label="Thêm bước" className="w-12 px-0" /></form>
        </div>
      </Field>
      <Card className="px-4"><ToggleRow label="Nên chụp ảnh kết quả" checked={reqPhoto} onChange={setReqPhoto} /></Card>
    </Page>
  );
}

// ===================== K05 — Danh sách vấn đề =====================
export function Issues() {
  const s = useApp();
  const users = useUsers();
  const [tab, setTab] = useState<IssueStatus>('moi');
  const [type, setType] = useState('all');
  const [level, setLevel] = useState<'all' | IssueLevel>('all');
  const all = s.reports.filter((r) => r.issue);
  const list = all.filter((r) => r.issue!.status === tab && (type === 'all' || r.issue!.type === type) && (level === 'all' || r.issue!.level === level));
  const overdue = all.filter((r) => r.issue!.status !== 'da_xong' && r.issue!.due && r.issue!.due < TODAY_ISO).length;
  return (
    <Page title="Danh sách vấn đề" subtitle={`${all.filter((r) => r.issue!.status !== 'da_xong').length} đang mở · ${overdue} quá hạn`} back id="K05">
      <Tabs value={tab} onChange={setTab} tabs={(['moi', 'dang_xu_ly', 'da_xong'] as IssueStatus[]).map((st) => ({ value: st, label: ISSUE_STATUS_LABEL[st], count: all.filter((r) => r.issue!.status === st).length }))} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:flex-wrap md:px-0">
        <Chip active={type === 'all'} onClick={() => setType('all')}>Mọi loại</Chip>
        {ISSUE_TYPES.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}
        {(Object.keys(ISSUE_LEVEL_LABEL) as IssueLevel[]).map((l) => <Chip key={l} active={level === l} onClick={() => setLevel(level === l ? 'all' : l)}>{ISSUE_LEVEL_LABEL[l]}</Chip>)}
      </div>
      {list.length ? (
        <ListCard>
          {list.map((r) => {
            const u = users.find((x) => x.id === r.userId);
            const a = users.find((x) => x.id === r.issue!.assigneeId);
            return <ListItem key={r.id} to={`/work/${r.id}`} icon={TriangleAlert} iconColor={r.issue!.level === 'khan_cap' ? '#DC2626' : r.issue!.level === 'can_xu_ly' ? '#D97706' : '#6B7280'} title={r.issue!.desc} subtitle={`${u?.name} · ${ago(r.at)}${a ? ` · xử lý: ${a.name}` : ''}${r.issue!.due ? ` · hạn ${fmtDM(r.issue!.due)}` : ''}`} meta={<><Badge tone={LEVEL_TONE[r.issue!.level]}>{ISSUE_LEVEL_LABEL[r.issue!.level]}</Badge><Badge>{r.issue!.type}</Badge><Badge tone={STATUS_TONE[r.issue!.status]}>{ISSUE_STATUS_LABEL[r.issue!.status]}</Badge></>} />;
          })}
        </ListCard>
      ) : <EmptyState icon={CircleCheck} title="Không có vấn đề" />}
    </Page>
  );
}
