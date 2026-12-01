// Phân tầng công việc: Sếp → quản lý bộ phận → người bên dưới.
//  - Việc định kỳ (ngày / tuần / tháng) + đánh dấu làm xong từng ngày.
//  - Đội của tôi: cấp dưới hôm nay làm gì, kiểm tra (nghiệm thu) kết quả Đạt / Chưa đạt.
//  - Giao lại mảng việc cho người khác làm thay khi bận (ủy quyền có thời hạn).
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Repeat, Plus, Check, X, Users, ListChecks, ShieldCheck, Undo2, Pencil, Trash2, Send, CircleCheck, Clock, UserCheck, Forward, MessageCircle } from 'lucide-react';
import { useApp, usePerms, useEffectiveUser, type Task } from '@/store/app';
import { AREA, AREAS, FREQ_LABEL, WEEKDAY_LABEL, isActiveDelegation, mayAssign, mayReview, ownsArea, routineDoers, routineDueOn, routineLogId, routineRule, teamOf, type Delegation, type Freq, type Routine, type RoutineLog } from '@/domain/org';
import { STAFF } from '@/mock/users';
import { FEED_WORKERS } from '@/mock/feed';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, ago, addDays, fmtDM, fmtLongDate, fmtTime, isoDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Avatar, Badge, Button, Callout, Card, Checkbox, ChipGroup, EmptyState, Field, Input, ListCard, MultiChips, Section, Segmented, Select, Tabs, Textarea, ToggleRow } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, PhotoStrip, Sheet, photoUrls, type Photo } from '@/components/overlay';
import { PeoplePicker } from '@/components/people';
import { DictateButton, appendText } from '@/components/dictate';

const WORK = '#7C3AED';
const lastDays = (n: number) => Array.from({ length: n }, (_, i) => isoDate(addDays(TODAY, i - n + 1)));
const peopleOptions = () => [...new Set([...FEED_WORKERS, ...STAFF])];

function useMe() {
  const s = useApp();
  return s.viewAsId ?? s.userId ?? '';
}

/** Người tôi được giao việc: chính tôi + cấp dưới; quản lý toàn trại → mọi người. */
export function useAssignable() {
  const s = useApp();
  const p = usePerms();
  const me = useMe();
  return useMemo(() => {
    const live = s.users.filter((u) => u.active && !u.deleted && !u.roles.includes('ADMIN'));
    return canDo(p, 'work', 'approve') ? live : live.filter((u) => u.id === me || u.managerId === me);
  }, [s.users, p, me]);
}

// ===================== Việc định kỳ =====================
export function Routines() {
  const s = useApp();
  const p = usePerms();
  const me = useMe();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'today' | 'all'>(params.get('tab') === 'all' ? 'all' : 'today');
  const [edit, setEdit] = useState<Routine | 'new' | null>(params.get('new') ? 'new' : null);
  const [doing, setDoing] = useState<Routine | null>(null);
  const team = new Set(teamOf(s.users, me).map((u) => u.id));
  const boss = canDo(p, 'work', 'approve');
  const canCreate = boss || team.size > 0 || canDo(p, 'work', 'create');
  const mineToday = s.routines.filter((r) => routineDueOn(r, TODAY_ISO) && routineDoers(r, s.delegations, TODAY_ISO).includes(me));
  const teamToday = s.routines.filter((r) => routineDueOn(r, TODAY_ISO) && !mineToday.includes(r) && (boss || r.assignees.some((a) => team.has(a))));
  const visible = s.routines.filter((r) => boss || r.createdBy === me || r.assignees.includes(me) || r.assignees.some((a) => team.has(a)));
  const log = (r: Routine, d = TODAY_ISO) => s.routineLogs.find((l) => l.id === routineLogId(r.id, d));
  const doneMine = mineToday.filter((r) => log(r)).length;
  return (
    <Page title="Việc định kỳ" subtitle={fmtLongDate(TODAY)} back id="K06" actions={canCreate ? <Button size="sm" variant="secondary" icon={Plus} onClick={() => setEdit('new')}>Thêm</Button> : undefined}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'today', label: 'Hôm nay', count: mineToday.length - doneMine }, { value: 'all', label: 'Tất cả việc định kỳ', count: visible.length }]} />
      {tab === 'today' ? (
        <>
          <Section title="Việc của tôi" icon={ListChecks} count={mineToday.length}>
            {mineToday.length ? (
              <ListCard>{mineToday.map((r) => <RoutineRow key={r.id} r={r} log={log(r)} me={me} onDo={() => setDoing(r)} />)}</ListCard>
            ) : <EmptyState icon={CircleCheck} title="Hôm nay không có việc định kỳ" />}
          </Section>
          {teamToday.length > 0 && (
            <Section title={boss ? 'Các bộ phận' : 'Đội của tôi'} icon={Users} count={teamToday.length}>
              <ListCard>{teamToday.map((r) => <RoutineRow key={r.id} r={r} log={log(r)} me={me} onDo={() => setDoing(r)} />)}</ListCard>
            </Section>
          )}
        </>
      ) : visible.length ? (
        <ListCard>
          {visible.map((r) => (
            <div key={r.id} className={cn('space-y-2 px-4 py-3', !r.active && 'opacity-60')}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.title}{!r.active && <Badge className="ml-2">Đã ngừng</Badge>}</p>
                  <p className="text-[14px] text-muted"><Repeat className="mr-1 inline size-3.5" />{routineRule(r)} · {r.assignees.map((a) => s.users.find((u) => u.id === a)?.name ?? a).join(', ')}{r.area ? ` · ${AREA[r.area]?.label ?? ''}` : ''}</p>
                </div>
                {(r.createdBy === me || boss) && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEdit(r)}>Sửa</Button>}
              </div>
              <WeekDots r={r} />
            </div>
          ))}
        </ListCard>
      ) : <EmptyState icon={Repeat} title="Chưa có việc định kỳ" />}
      {edit && <RoutineSheet routine={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {doing && <RoutineDoneSheet r={doing} prev={log(doing)} onClose={() => setDoing(null)} />}
    </Page>
  );
}

function RoutineRow({ r, log, me, onDo }: { r: Routine; log?: RoutineLog; me: string; onDo: () => void }) {
  const s = useApp();
  const p = usePerms();
  const doers = routineDoers(r, s.delegations, TODAY_ISO);
  const iDo = doers.includes(me) || mayAssign(p, s.users, me, r.assignees);
  const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? id;
  const sub = [r.time, doers.map(name).join(', '), r.checklist.length ? `${r.checklist.length} bước` : ''].filter(Boolean).join(' · ');
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', log ? (log.review?.ok === false ? 'bg-red-100 text-danger' : 'bg-green-100 text-green-700') : 'bg-surface-2 text-muted')}>{log ? (log.review?.ok === false ? <X className="size-5" /> : <Check className="size-5" />) : <Repeat className="size-5" />}</span>
      <div className="min-w-0 flex-1">
        {r.link ? <Link to={r.link} className="font-semibold text-ink hover:underline">{r.title}</Link> : <p className="font-semibold">{r.title}</p>}
        <p className="text-[14px] text-muted">{log ? `Xong ${fmtTime(log.at)} · ${name(log.by)}${log.workers?.length ? ` (${log.workers.join(', ')})` : ''}${log.review ? (log.review.ok ? ' · ✓ đạt' : ` · ✗ chưa đạt: ${log.review.note ?? ''}`) : ''}` : sub}</p>
      </div>
      {iDo && (!log || log.review?.ok === false) && <Button size="sm" icon={Check} onClick={onDo}>{log ? 'Làm lại' : 'Xong'}</Button>}
      {log && !log.review && log.by === me && <Button size="sm" variant="ghost" icon={Undo2} aria-label="Bỏ đánh dấu xong" onClick={() => void s.run('routines.undo', { routineId: r.id }, { toast: 'Đã bỏ đánh dấu' })} />}
    </div>
  );
}

/** 7 ngày gần nhất: xanh = đã làm, đỏ = bỏ lỡ, xám = không có lịch. */
function WeekDots({ r }: { r: Routine }) {
  const logs = useApp((s) => s.routineLogs);
  return (
    <div className="flex gap-1.5" aria-label="7 ngày gần nhất">
      {lastDays(7).map((d) => {
        const due = routineDueOn({ ...r, active: true }, d) && d >= r.at.slice(0, 10);
        const l = logs.find((x) => x.id === routineLogId(r.id, d));
        const tone = !due ? 'bg-surface-2 text-muted' : l ? (l.review?.ok === false ? 'bg-red-100 text-danger' : 'bg-green-100 text-green-700') : d === TODAY_ISO ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-danger';
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
        return <span key={d} title={`${fmtDM(d)}: ${!due ? 'không có lịch' : l ? 'đã làm' : d === TODAY_ISO ? 'chưa làm' : 'bỏ lỡ'}`} className={cn('grid h-8 w-9 place-items-center rounded-md text-[12px] font-semibold', tone)}>{WEEKDAY_LABEL[dow === 0 ? 7 : dow]}</span>;
      })}
    </div>
  );
}

function RoutineDoneSheet({ r, prev, onClose }: { r: Routine; prev?: RoutineLog; onClose: () => void }) {
  const s = useApp();
  const [note, setNote] = useState(prev?.note ?? '');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [workers, setWorkers] = useState<string[]>(prev?.workers ?? []);
  const [checks, setChecks] = useState<boolean[]>(r.checklist.map(() => false));
  const save = () => void s.run('routines.done', { routineId: r.id, note: note.trim() || undefined, photos: photoUrls(photos), workers }, { toast: 'Đã ghi xong ✓' }).then((x) => x && onClose());
  return (
    <Sheet open onClose={onClose} title={r.title} size="lg" footer={<Button block size="lg" icon={Send} onClick={save}>GHI ĐÃ XONG</Button>}>
      <div className="space-y-4 pt-2">
        {prev?.review?.ok === false && <Callout tone="bad" title="Lần trước chưa đạt">{prev.review.note}</Callout>}
        {r.note && <Callout tone="info">{r.note}</Callout>}
        {r.checklist.length > 0 && <Card className="px-4 py-1">{r.checklist.map((c, i) => <Checkbox key={i} checked={checks[i]} onChange={(v) => setChecks(checks.map((x, j) => (j === i ? v : x)))} label={c} />)}</Card>}
        <Field label="Người làm thực tế (nếu có người khác làm)"><PeoplePicker value={workers} onChange={setWorkers} options={peopleOptions()} /></Field>
        <Field label="Ghi chú (nếu có)" aside={<DictateButton onText={(t) => setNote((x) => appendText(x, t))} />}><Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[72px]" /></Field>
        <PhotoPicker photos={photos} onChange={setPhotos} label={r.requirePhoto ? 'Ảnh kết quả (nên có)' : 'Ảnh kết quả'} />
        {r.link && <Link to={r.link} className="block text-center text-[15px] font-semibold text-brand-600">Mở màn ghi chi tiết ›</Link>}
      </div>
    </Sheet>
  );
}

export function RoutineSheet({ routine, onClose }: { routine?: Routine; onClose: () => void }) {
  const s = useApp();
  const p = usePerms();
  const me = useMe();
  const people = useAssignable();
  const [f, setF] = useState(() => ({
    title: routine?.title ?? '', area: routine?.area ?? '', assignees: routine?.assignees ?? (people.some((u) => u.id !== me) ? [] : [me]), freq: routine?.freq ?? ('ngay' as Freq),
    days: routine?.days ?? [], time: routine?.time ?? '', checklist: routine?.checklist ?? [], requirePhoto: routine?.requirePhoto ?? false, note: routine?.note ?? '', active: routine?.active ?? true,
  }));
  const [step, setStep] = useState('');
  const [del, setDel] = useState(false);
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const areas = AREAS.filter((a) => canDo(p, a.module, 'view'));
  const ok = f.title.trim().length >= 3 && f.assignees.length > 0 && (f.freq === 'ngay' || f.days.length > 0);
  const save = () =>
    void s.run('routines.save', { id: routine?.id, title: f.title.trim(), area: f.area || undefined, assignees: f.assignees, freq: f.freq, days: f.days, time: f.time || undefined, checklist: f.checklist, requirePhoto: f.requirePhoto, note: f.note.trim() || undefined, active: f.active }, { toast: routine ? 'Đã lưu việc định kỳ ✓' : 'Đã thêm việc định kỳ ✓' })
      .then((r) => r && onClose());
  const toggleDay = (d: number) => set({ days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] });
  return (
    <Sheet open onClose={onClose} title={routine ? 'Sửa việc định kỳ' : 'Thêm việc định kỳ'} size="lg" footer={<div className="flex gap-2">{routine && <Button variant="outline" className="border-danger text-danger" icon={Trash2} onClick={() => setDel(true)}>Xoá</Button>}<Button className="flex-1" size="lg" disabled={!ok} onClick={save}>LƯU</Button></div>}>
      <div className="space-y-4 pt-2">
        <Field label="Tên việc" required><Input value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="vd Vệ sinh máng uống 3 khu" /></Field>
        <Field label="Người làm" required hint={canDo(p, 'work', 'approve') ? undefined : 'Bạn giao được cho mình và người trong đội của mình'}>
          <MultiChips value={f.assignees} onChange={(v) => set({ assignees: v })} options={people.map((u) => ({ value: u.id, label: u.id === me ? `${u.name} (tôi)` : u.name }))} />
        </Field>
        <Field label="Lặp lại"><Segmented value={f.freq} onChange={(v) => set({ freq: v, days: [] })} options={(Object.keys(FREQ_LABEL) as Freq[]).map((k) => ({ value: k, label: FREQ_LABEL[k] }))} /></Field>
        {f.freq === 'tuan' && <Field label="Vào thứ"><div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5, 6, 7].map((d) => <Button key={d} size="sm" variant={f.days.includes(d) ? 'secondary' : 'outline'} aria-pressed={f.days.includes(d)} onClick={() => toggleDay(d)}>{WEEKDAY_LABEL[d]}</Button>)}</div></Field>}
        {f.freq === 'thang' && <Field label="Vào ngày" hint="Chọn 31 = ngày cuối tháng"><div className="flex flex-wrap gap-1.5">{Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <button key={d} type="button" aria-pressed={f.days.includes(d)} onClick={() => toggleDay(d)} className={cn('num grid size-11 place-items-center rounded-[10px] border text-[15px] font-semibold', f.days.includes(d) ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-surface text-ink-2')}>{d}</button>)}</div></Field>}
        <Field label="Giờ (tuỳ chọn)"><Input type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} className="max-w-[160px]" /></Field>
        {areas.length > 0 && <Field label="Thuộc mảng việc" hint="Ai được giao lại mảng này sẽ thấy việc này khi làm thay"><Select value={f.area} onChange={(v) => set({ area: v })} options={[{ value: '', label: '— Không —' }, ...areas.map((a) => ({ value: a.key, label: a.label }))]} /></Field>}
        <Field label="Các bước (tuỳ chọn)">
          <div className="space-y-2">
            {f.checklist.map((x, i) => <div key={i} className="flex items-center gap-2 rounded-[10px] bg-surface-2 px-3 py-2"><span className="flex-1">{x}</span><button type="button" aria-label={`Bỏ bước ${x}`} onClick={() => set({ checklist: f.checklist.filter((_, j) => j !== i) })}><Trash2 className="size-4 text-muted" /></button></div>)}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (step.trim()) { set({ checklist: [...f.checklist, step.trim()] }); setStep(''); } }}><Input value={step} onChange={(e) => setStep(e.target.value)} placeholder="Thêm bước…" className="flex-1" /><Button type="submit" variant="secondary" icon={Plus} aria-label="Thêm bước" className="w-12 px-0" /></form>
          </div>
        </Field>
        <Field label="Hướng dẫn / ghi chú"><Textarea value={f.note} onChange={(e) => set({ note: e.target.value })} className="min-h-[64px]" /></Field>
        <Card className="divide-y divide-line px-4">
          <ToggleRow label="Nên chụp ảnh kết quả" checked={f.requirePhoto} onChange={(v) => set({ requirePhoto: v })} />
          {routine && <ToggleRow label="Đang áp dụng" hint="Tắt để tạm ngừng, giữ lịch sử" checked={f.active} onChange={(v) => set({ active: v })} />}
        </Card>
      </div>
      <ConfirmSheet open={del} onClose={() => setDel(false)} mode="confirm" title="Xoá việc định kỳ?" confirmLabel="Xoá" onConfirm={() => void s.run('routines.delete', { id: routine!.id }, { toast: 'Đã xoá' }).then((r) => r && onClose())}>
        <p className="text-ink-2">Xoá cả lịch sử các lần làm. Muốn giữ lịch sử thì tắt “Đang áp dụng”.</p>
      </ConfirmSheet>
    </Sheet>
  );
}

// ===================== Đội của tôi & kiểm tra kết quả =====================
export type ReviewItem = { kind: 'task'; t: Task } | { kind: 'routine'; l: RoutineLog; r: Routine };

export function Team() {
  const s = useApp();
  const p = usePerms();
  const me = useMe();
  const user = useEffectiveUser();
  const [review, setReview] = useState<{ item: ReviewItem; ok: boolean } | null>(null);
  const team = teamOf(s.users, me);
  const week = lastDays(7)[0];
  const pending: ReviewItem[] = useMemo(() => [
    ...s.tasks.filter((t) => t.status === 'xong' && !t.review && mayReview(p, s.users, me, t.createdBy, t.doneBy)).map((t) => ({ kind: 'task' as const, t })),
    ...s.routineLogs.filter((l) => !l.review && l.date >= week).flatMap((l) => {
      const r = s.routines.find((x) => x.id === l.routineId);
      return r && mayReview(p, s.users, me, r.createdBy, l.by) ? [{ kind: 'routine' as const, l, r }] : [];
    }),
  ].sort((a, b) => (b.kind === 'task' ? b.t.doneAt ?? '' : b.l.at).localeCompare(a.kind === 'task' ? a.t.doneAt ?? '' : a.l.at)), [s.tasks, s.routineLogs, s.routines, s.users, p, me, week]);
  const name = (id?: string) => s.users.find((u) => u.id === id)?.name ?? id ?? '—';
  return (
    <Page title="Đội của tôi" subtitle={user?.roles.includes('OWNER') ? 'Quản lý các bộ phận' : `${team.length} người dưới quyền`} back id="K07" wide>
      <Section title="Cần kiểm tra kết quả" icon={ShieldCheck} count={pending.length}>
        {pending.length ? (
          <div className="grid gap-2.5 lg:grid-cols-2">
            {pending.slice(0, 30).map((it) => {
              const key = it.kind === 'task' ? it.t.id : it.l.id;
              const title = it.kind === 'task' ? it.t.title : it.r.title;
              const who = it.kind === 'task' ? it.t.doneBy : it.l.by;
              const at = it.kind === 'task' ? it.t.doneAt : it.l.at;
              const note = it.kind === 'task' ? it.t.doneNote : it.l.note;
              const photos = it.kind === 'task' ? it.t.donePhotos ?? [] : it.l.photos;
              const workers = it.kind === 'task' ? it.t.doneWorkers : it.l.workers;
              return (
                <Card key={key} className="space-y-2 p-4">
                  <div className="flex items-start gap-2">
                    <Badge tone={it.kind === 'task' ? 'blue' : 'gray'} icon={it.kind === 'task' ? ListChecks : Repeat}>{it.kind === 'task' ? 'Việc giao' : 'Định kỳ'}</Badge>
                    <p className="min-w-0 flex-1 font-semibold">{title}</p>
                  </div>
                  <p className="text-[14px] text-muted">{name(who)}{workers?.length ? ` · làm: ${workers.join(', ')}` : ''}{at ? ` · ${ago(at)}` : ''}</p>
                  {note && <p className="whitespace-pre-line text-[15px] text-ink-2"><MessageCircle className="mr-1 inline size-4 text-muted" />{note}</p>}
                  {photos.length > 0 && <PhotoStrip urls={photos} at={at} size={72} />}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button variant="outline" className="border-danger text-danger" icon={X} onClick={() => setReview({ item: it, ok: false })}>Chưa đạt</Button>
                    <Button icon={Check} onClick={() => setReview({ item: it, ok: true })}>Đạt</Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : <EmptyState icon={CircleCheck} title="Không có kết quả chờ kiểm tra" text="Việc cấp dưới báo xong sẽ hiện ở đây để bạn kiểm tra." />}
      </Section>
      <Section title={user?.roles.includes('OWNER') ? 'Quản lý bộ phận' : 'Thành viên'} icon={Users} count={team.length}>
        {team.length ? (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{team.map((u) => <MemberCard key={u.id} userId={u.id} />)}</div>
        ) : <EmptyState icon={Users} title="Chưa có ai dưới quyền" text="Quản trị (Như) đặt “Cấp trên” cho từng tài khoản trong Quản trị → Tài khoản." />}
      </Section>
      {review && <ReviewSheet item={review.item} ok={review.ok} onClose={() => setReview(null)} />}
    </Page>
  );
}

export function MemberCard({ userId }: { userId: string }) {
  const s = useApp();
  const u = s.users.find((x) => x.id === userId)!;
  const due = s.routines.filter((r) => routineDueOn(r, TODAY_ISO) && routineDoers(r, s.delegations, TODAY_ISO).includes(u.id));
  const done = due.filter((r) => s.routineLogs.some((l) => l.id === routineLogId(r.id, TODAY_ISO)));
  const open = s.tasks.filter((t) => t.assignees.includes(u.id) && t.status !== 'xong');
  const late = open.filter((t) => t.due < TODAY_ISO);
  const sent = s.reports.some((r) => r.userId === u.id && r.date === TODAY_ISO);
  const under = teamOf(s.users, u.id).length;
  const covering = s.delegations.filter((d) => d.to === u.id && isActiveDelegation(d, TODAY_ISO));
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={u.name} color={u.color} photo={u.avatar} size={44} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{u.name}</p>
          <p className="truncate text-caption text-muted">{u.title}{under ? ` · ${under} người dưới quyền` : ''}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[10px] bg-surface-2 p-2"><p className="num text-[18px] font-extrabold">{done.length}/{due.length}</p><p className="text-[12px] text-muted">Định kỳ</p></div>
        <div className={cn('rounded-[10px] p-2', late.length ? 'bg-red-50 text-danger dark:bg-red-500/10' : 'bg-surface-2')}><p className="num text-[18px] font-extrabold">{open.length}</p><p className="text-[12px]">{late.length ? `${late.length} quá hạn` : 'Việc mở'}</p></div>
        <div className={cn('rounded-[10px] p-2', sent ? 'bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300' : 'bg-surface-2')}><p className="text-[18px] font-extrabold">{sent ? '✓' : '—'}</p><p className="text-[12px]">Báo cáo</p></div>
      </div>
      {covering.length > 0 && <p className="text-caption text-muted"><Forward className="mr-1 inline size-3.5" />Đang làm thay: {covering.map((d) => AREA[d.area]?.label).join(', ')}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Link to={`/work/tasks/new?to=${u.id}`}><Button block size="sm" variant="outline" icon={Plus}>Giao việc</Button></Link>
        <Link to={`/work/tasks?who=${u.id}`}><Button block size="sm" variant="ghost" icon={ListChecks}>Xem việc</Button></Link>
      </div>
    </Card>
  );
}

export function ReviewSheet({ item, ok, onClose }: { item: ReviewItem; ok: boolean; onClose: () => void }) {
  const s = useApp();
  const [note, setNote] = useState('');
  const title = item.kind === 'task' ? item.t.title : item.r.title;
  const save = () => {
    const done = (r: unknown) => r && onClose();
    if (item.kind === 'task') void s.run('tasks.review', { id: item.t.id, ok, note: note.trim() || undefined }, { toast: ok ? 'Đã đánh giá đạt ✓' : 'Đã trả lại để làm lại' }).then(done);
    else void s.run('routines.review', { logId: item.l.id, ok, note: note.trim() || undefined }, { toast: ok ? 'Đã đánh giá đạt ✓' : 'Đã báo chưa đạt' }).then(done);
  };
  return (
    <Sheet open onClose={onClose} title={ok ? 'Kết quả đạt' : 'Chưa đạt — cần làm lại'} footer={<Button block size="lg" variant={ok ? 'primary' : 'danger'} disabled={!ok && !note.trim()} onClick={save}>{ok ? 'XÁC NHẬN ĐẠT' : 'GỬI YÊU CẦU LÀM LẠI'}</Button>}>
      <div className="space-y-3 pt-2">
        <p className="font-semibold">{title}</p>
        <Field label={ok ? 'Nhận xét (tuỳ chọn)' : 'Cần sửa gì'} required={!ok} aside={<DictateButton onText={(t) => setNote((x) => appendText(x, t))} />}>
          <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder={ok ? 'vd Làm tốt' : 'vd Máng khu 2 còn bẩn, rửa lại'} className="min-h-[88px]" />
        </Field>
        {!ok && item.kind === 'task' && <p className="text-caption text-muted">Việc chuyển về “Đang làm”, người làm nhận thông báo.</p>}
      </div>
    </Sheet>
  );
}

// ===================== Giao lại mảng việc (làm thay) =====================
export function DelegationScreen() {
  const s = useApp();
  const p = usePerms();
  const me = useMe();
  const [params] = useSearchParams();
  const base = s.perms[me];
  const mine = AREAS.filter((a) => ownsArea(base, a));
  const active = s.delegations.filter((d) => isActiveDelegation(d, TODAY_ISO) || (d.status === 'active' && d.since > TODAY_ISO));
  const [giving, setGiving] = useState<string | null>(() => (params.get('area') && mine.some((a) => a.key === params.get('area')) ? params.get('area') : null));
  const [revoke, setRevoke] = useState<Delegation | null>(null);
  const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? id;
  const covering = active.filter((d) => d.to === me);
  const others = canDo(p, 'work', 'approve') ? active.filter((d) => d.from !== me && d.to !== me) : [];
  const history = s.delegations.filter((d) => (d.from === me || d.to === me) && !active.includes(d)).slice(0, 10);
  const row = (d: Delegation, action?: 'thu' | 'tra') => (
    <div key={d.id} className="flex items-center gap-3 px-4 py-3">
      <Forward className="size-5 shrink-0" style={{ color: WORK }} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{AREA[d.area]?.label ?? d.area}</p>
        <p className="text-[14px] text-muted">{name(d.to)} làm thay {name(d.from)} · {d.until ? `đến hết ${fmtDM(d.until)}` : 'đến khi thu hồi'}{d.note ? ` · ${d.note}` : ''}</p>
      </div>
      {action && <Button size="sm" variant="outline" onClick={() => setRevoke(d)}>{action === 'thu' ? 'Thu hồi' : 'Trả lại'}</Button>}
    </div>
  );
  return (
    <Page title="Giao lại mảng việc" subtitle="Bận thì giao người khác làm thay — có thời hạn" back id="K08">
      <Callout tone="info" icon={Forward}>Người làm thay được cấp quyền của mảng đó trong thời gian giao, thấy việc định kỳ của mảng, và tự hết quyền khi hết hạn hoặc bạn thu hồi.</Callout>
      {covering.length > 0 && <Section title="Tôi đang làm thay" icon={UserCheck} count={covering.length}><ListCard>{covering.map((d) => row(d, 'tra'))}</ListCard></Section>}
      <Section title="Mảng tôi phụ trách" icon={ShieldCheck} count={mine.length}>
        {mine.length ? (
          <ListCard>
            {mine.map((a) => {
              const dl = active.filter((d) => d.area === a.key && d.from === me);
              return (
                <div key={a.key} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <Link to={a.to} className="font-semibold text-ink hover:underline">{a.label}</Link>
                      <p className="text-[14px] text-muted">{dl.length ? dl.map((d) => `${name(d.to)}${d.until ? ` đến ${fmtDM(d.until)}` : ''}`).join(', ') + ' đang làm thay' : 'Tôi tự làm'}</p>
                    </div>
                    <Button size="sm" variant="secondary" icon={Forward} onClick={() => setGiving(a.key)}>Giao lại</Button>
                  </div>
                  {dl.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{dl.map((d) => <Button key={d.id} size="sm" variant="ghost" icon={Undo2} onClick={() => setRevoke(d)}>Thu hồi từ {name(d.to)}</Button>)}</div>}
                </div>
              );
            })}
          </ListCard>
        ) : <EmptyState icon={ShieldCheck} title="Bạn chưa phụ trách mảng nào" text="Người phụ trách (quyền Sửa ở bộ phận) mới giao lại được." />}
      </Section>
      {others.length > 0 && <Section title="Các ủy quyền khác đang hiệu lực" icon={Users} count={others.length}><ListCard>{others.map((d) => row(d, 'thu'))}</ListCard></Section>}
      {history.length > 0 && <Section title="Đã kết thúc" icon={Clock}><ListCard>{history.map((d) => row(d))}</ListCard></Section>}
      {giving && <GiveSheet area={giving} onClose={() => setGiving(null)} />}
      <ConfirmSheet open={!!revoke} onClose={() => setRevoke(null)} mode="confirm" title={revoke?.to === me ? 'Trả lại mảng việc?' : 'Thu hồi làm thay?'} confirmLabel={revoke?.to === me ? 'Trả lại' : 'Thu hồi'} onConfirm={() => revoke && void s.run('delegation.revoke', { id: revoke.id }, { toast: 'Đã kết thúc làm thay' })}>
        {revoke && <p className="text-ink-2">{name(revoke.to)} thôi làm thay “{AREA[revoke.area]?.label}” và hết quyền của mảng này ngay.</p>}
      </ConfirmSheet>
    </Page>
  );
}

function GiveSheet({ area, onClose }: { area: string; onClose: () => void }) {
  const s = useApp();
  const me = useMe();
  const a = AREA[area];
  const people = s.users.filter((u) => u.active && !u.deleted && u.id !== me && !u.roles.includes('OWNER'));
  const team = new Set(teamOf(s.users, me).map((u) => u.id));
  const [to, setTo] = useState(people.find((u) => team.has(u.id))?.id ?? '');
  const [mode, setMode] = useState<'date' | 'open'>('date');
  const [until, setUntil] = useState(isoDate(addDays(TODAY, 2)));
  const [note, setNote] = useState('');
  const save = () => void s.run('delegation.add', { area, to, until: mode === 'date' ? until : undefined, note: note.trim() || undefined }, { toast: `Đã giao “${a.label}” ✓` }).then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title={`Giao lại: ${a.label}`} footer={<Button block size="lg" icon={Forward} disabled={!to || (mode === 'date' && until < TODAY_ISO)} onClick={save}>GIAO LẠI</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Người làm thay" required>
          <ChipGroup value={to} onChange={setTo} options={[...people].sort((x, y) => Number(team.has(y.id)) - Number(team.has(x.id))).map((u) => ({ value: u.id, label: team.has(u.id) ? `${u.name} · đội tôi` : u.name }))} />
        </Field>
        <Field label="Thời hạn"><Segmented value={mode} onChange={setMode} options={[{ value: 'date', label: 'Đến ngày' }, { value: 'open', label: 'Đến khi thu hồi' }]} /></Field>
        {mode === 'date' && <Field label="Đến hết ngày"><Input type="date" value={until} min={TODAY_ISO} onChange={(e) => setUntil(e.target.value)} /></Field>}
        <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Tôi đi nhận bò ở Paksan 2 ngày" /></Field>
        <p className="text-caption text-muted">Cấp kèm quyền: {a.grants.map(([m, l]) => `${m === 'feed' ? 'Thức ăn' : m === 'herd' ? 'Đàn' : m === 'vet' ? 'Thú y' : m === 'crop' ? 'Vùng trồng' : m === 'warehouse' ? 'Kho' : 'Kế toán'} · ${l === 'view' ? 'Xem' : l === 'create' ? 'Ghi' : l === 'confirm' ? 'Xác nhận' : 'Duyệt'}`).join(', ')}.</p>
      </div>
    </Sheet>
  );
}
