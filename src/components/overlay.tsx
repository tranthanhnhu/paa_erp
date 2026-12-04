import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { CircleCheck, CircleX, Info, TriangleAlert, Undo2, X, Camera, ImagePlus, MapPin, FileText, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '@/store/toast';
import { cn } from '@/lib/utils';
import { fmtDM, fmtTime } from '@/lib/format';
import { Button, Textarea } from './ui';
import { uploadPhoto } from '@/lib/api';
import { isPhotoUrl } from '@/domain/model';

// ===================== Bottom sheet (mobile) / dialog (desktop) =====================
export function Sheet({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg' | 'xl' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    requestAnimationFrame(() => ref.current?.focus());
    return () => {
      document.removeEventListener('keydown', onKey);
      html.style.overflow = prevOverflow;
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6">
      <div className="absolute inset-0 animate-fade-in bg-black/45" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92dvh] w-full animate-sheet-up flex-col rounded-t-[22px] bg-surface shadow-2xl outline-none md:rounded-[20px]',
          size === 'xl' ? 'md:max-w-4xl' : size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-lg',
        )}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line md:hidden" aria-hidden />
        {title && (
          <div className="flex items-center gap-2 px-4 pb-1 pt-2 md:pt-4">
            <h2 className="min-w-0 flex-1 text-h2 text-ink">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-11 place-items-center rounded-full hover:bg-surface-2">
              <X className="size-6" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Confirm / reject sheet — spec §2.5 "Signature/Confirm sheet". Reject requires a reason. */
export function ConfirmSheet({ open, onClose, title, mode, onConfirm, confirmLabel = 'Xác nhận', children }: { open: boolean; onClose: () => void; title: string; mode: 'confirm' | 'reject'; onConfirm: (reason?: string) => void; confirmLabel?: string; children?: ReactNode }) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  const reject = mode === 'reject';
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose} className="flex-1">Hủy</Button>
          <Button variant={reject ? 'danger' : 'primary'} className="flex-[2]" disabled={reject && reason.trim().length < 3} onClick={() => { onConfirm(reject ? reason.trim() : undefined); onClose(); }}>
            {reject ? 'Từ chối' : confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 pt-2">
        {children}
        {reject && (
          <div className="space-y-1.5">
            <label htmlFor="reject-reason" className="text-[15px] font-semibold text-ink-2">Lý do từ chối <span className="text-danger">*</span></label>
            <Textarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nhập lý do (bắt buộc)…" autoFocus />
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ===================== Toaster — "Đã lưu ✓" + Hoàn tác 5 giây =====================
export function Toaster() {
  const { toasts, dismiss } = useToast();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-h)+16px+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6">
      {toasts.map((t) => {
        const Icon = { success: CircleCheck, error: CircleX, info: Info, warning: TriangleAlert }[t.kind];
        const color = { success: 'text-green-400', error: 'text-red-400', info: 'text-sky-300', warning: 'text-amber-300' }[t.kind];
        return (
          <div key={t.id} role="status" className="pointer-events-auto flex w-full max-w-md animate-toast-in items-center gap-3 rounded-[14px] bg-[#111827] px-4 py-3 text-white shadow-2xl">
            <Icon className={cn('size-6 shrink-0', color)} aria-hidden />
            <span className="min-w-0 flex-1 text-[15px] font-medium leading-5">{t.text}</span>
            {t.undo && (
              <button type="button" onClick={() => { t.undo!(); dismiss(t.id); }} className="inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-[15px] font-bold text-green-300 hover:bg-white/10">
                <Undo2 className="size-4" /> Hoàn tác
              </button>
            )}
            {t.action && (
              <button type="button" onClick={() => { t.action!.run(); dismiss(t.id); }} className="inline-flex h-10 items-center rounded-lg px-2.5 text-[15px] font-bold text-green-300 hover:bg-white/10">
                {t.action.label}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ===================== Ảnh — chụp/chọn → nén trên máy → tải lên máy chủ =====================
export interface Photo {
  id: string;
  /** /uploads/… sau khi tải lên */
  url?: string;
  label: string;
  at: Date;
}

/** Danh sách đường dẫn ảnh đã tải lên (gửi kèm lệnh). */
export const photoUrls = (ps: Photo[]) => ps.flatMap((p) => (p.url ? [p.url] : []));

const PLACEHOLDER_BG = ['#DCFCE7', '#FEF3C7', '#DBEAFE', '#FCE7F3', '#E0E7FF', '#F3F4F6'];

// ===================== Xem ảnh toàn màn hình =====================
export interface ViewItem { src: string; label: string; at?: Date }
interface LightboxState { items: ViewItem[]; index: number; open: (items: ViewItem[], index: number) => void; close: () => void; go: (d: number) => void }
export const useLightbox = create<LightboxState>((set, get) => ({
  items: [],
  index: 0,
  open: (items, index) => set({ items, index }),
  close: () => set({ items: [], index: 0 }),
  go: (d) => { const { items, index } = get(); if (items.length) set({ index: (index + d + items.length) % items.length }); },
}));

const srcOf = (p: { label: string; url?: string }) => p.url ?? (isPhotoUrl(p.label) ? p.label : undefined);
const validAt = (at?: Date) => (at && !Number.isNaN(new Date(at).getTime()) ? new Date(at) : undefined);

/** Lớp xem ảnh: vuốt / phím ← → để chuyển, chạm ảnh để phóng to, nút quay lại của điện thoại để đóng. */
export function Lightbox() {
  const { items, index, close, go } = useLightbox();
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const open = items.length > 0;
  const cur = items[index];

  useEffect(() => setZoom(null), [index, open]);
  useEffect(() => {
    if (!open) return;
    // Nút "quay lại" trên Android đóng ảnh thay vì rời trang.
    history.pushState({ paaLightbox: true }, '', location.href);
    const onPop = () => useLightbox.getState().close();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') history.back();
      else if (e.key === 'ArrowRight') useLightbox.getState().go(1);
      else if (e.key === 'ArrowLeft') useLightbox.getState().go(-1);
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('keydown', onKey);
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('keydown', onKey);
      html.style.overflow = prevOverflow;
    };
  }, [open]);
  if (!cur) return null;
  const at = validAt(cur.at);
  const pdf = cur.src.endsWith('.pdf');
  const dismiss = () => (history.state?.paaLightbox ? history.back() : close());
  return createPortal(
    <div className="fixed inset-0 z-[70] flex animate-fade-in flex-col bg-black/95 text-white" role="dialog" aria-modal="true" aria-label="Xem ảnh">
      <div className="flex items-center gap-2 px-2 pt-[calc(6px+env(safe-area-inset-top))]">
        <button type="button" onClick={dismiss} aria-label="Đóng" className="grid size-12 place-items-center rounded-full hover:bg-white/10"><X className="size-6" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{cur.label}</p>
          <p className="num text-caption text-white/65">{at ? `${fmtTime(at)} · ${fmtDM(at)}` : ''}{items.length > 1 ? `${at ? ' · ' : ''}${index + 1}/${items.length}` : ''}</p>
        </div>
        <a href={cur.src} download className="grid size-12 place-items-center rounded-full hover:bg-white/10" aria-label="Tải ảnh về"><Download className="size-5" /></a>
      </div>
      <div
        className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center overflow-hidden"
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const s0 = start.current;
          start.current = null;
          if (!s0 || zoom) return;
          const dx = e.clientX - s0.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s0.y)) go(dx < 0 ? 1 : -1);
        }}
      >
        {pdf ? (
          <a href={cur.src} target="_blank" rel="noopener" className="flex flex-col items-center gap-3 rounded-2xl bg-white/10 px-8 py-6"><FileText className="size-12" /><span className="font-semibold">Mở file PDF</span></a>
        ) : (
          <img
            key={cur.src}
            src={cur.src}
            alt={cur.label}
            draggable={false}
            onClick={(e) => {
              if (zoom) return setZoom(null);
              const r = e.currentTarget.getBoundingClientRect();
              setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
            }}
            className={cn('max-h-full max-w-full select-none object-contain transition-transform duration-200', zoom ? 'cursor-zoom-out' : 'cursor-zoom-in')}
            style={zoom ? { transform: 'scale(2.5)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
        )}
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Ảnh trước" className="absolute left-2 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-black/40 hover:bg-black/60 md:grid"><ChevronLeft className="size-7" /></button>
            <button type="button" onClick={() => go(1)} aria-label="Ảnh sau" className="absolute right-2 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-black/40 hover:bg-black/60 md:grid"><ChevronRight className="size-7" /></button>
          </>
        )}
      </div>
      {items.length > 1 && (
        <div className="flex justify-center gap-1.5 overflow-x-auto px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-2 scrollbar-none">
          {items.map((it, i) => (
            <button key={it.src + i} type="button" onClick={() => useLightbox.setState({ index: i })} aria-label={`Ảnh ${i + 1}`} className={cn('size-12 shrink-0 overflow-hidden rounded-lg border-2', i === index ? 'border-white' : 'border-transparent opacity-60')}>
              {it.src.endsWith('.pdf') ? <span className="grid size-full place-items-center bg-white/10"><FileText className="size-5" /></span> : <img src={it.src} alt="" className="size-full object-cover" />}
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

type TilePhoto = Photo | { label: string; url?: string; at?: Date; id?: string };

/** Ô ảnh: ảnh thật (đường dẫn /uploads/…) hoặc ô nhãn cho ảnh mẫu. Bấm ảnh thật để xem toàn màn hình (cả bộ ảnh `gallery`). */
export function PhotoTile({ photo, onRemove, size = 88, onClick, gallery }: { photo: TilePhoto; onRemove?: () => void; size?: number; onClick?: () => void; gallery?: TilePhoto[] }) {
  const src = srcOf(photo);
  const label = src && photo.label === src ? 'Ảnh' : photo.label;
  const idx = (label.length + (photo.id?.length ?? 0)) % PLACEHOLDER_BG.length;
  const pdf = src?.endsWith('.pdf');
  const at = validAt(photo.at);
  const view = () => {
    const list = (gallery ?? [photo]).flatMap((p): ViewItem[] => { const u = srcOf(p); return u ? [{ src: u, label: u === p.label ? 'Ảnh' : p.label, at: validAt(p.at) }] : []; });
    useLightbox.getState().open(list, Math.max(0, list.findIndex((x) => x.src === src)));
  };
  const stamp = at && (
    <span className={cn('inset-x-0 bottom-0 flex shrink-0 items-center gap-0.5 truncate bg-black/55 px-1 py-0.5 text-[9px] font-medium text-white num', src && !pdf && 'absolute')}>
      <MapPin className="size-2.5 shrink-0" aria-hidden />
      {fmtTime(at)}{size >= 80 ? ` ${fmtDM(at)}` : ''}
    </span>
  );
  const inner =
    src && !pdf ? (
      <>
        <img src={src} alt={label} loading="lazy" decoding="async" className="size-full object-cover" />
        {stamp}
      </>
    ) : (
      // Ảnh mẫu / PDF: nhãn ở phần trên, dải giờ nằm dưới (không đè chữ).
      <span className="flex size-full flex-col" style={{ background: pdf ? '#FEE2E2' : PLACEHOLDER_BG[idx] }}>
        <span className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 overflow-hidden px-1 text-center">
          {pdf ? <FileText className="size-6 shrink-0 text-red-700/70" aria-hidden /> : <Camera className={cn('shrink-0 text-black/35', size >= 72 ? 'size-5' : 'size-4')} aria-hidden />}
          {size >= 56 && <span className={cn('line-clamp-2 font-medium leading-3 text-black/60', size >= 80 ? 'text-[11px]' : 'text-[10px]')}>{pdf ? 'PDF' : label}</span>}
        </span>
        {stamp}
      </span>
    );
  const cls = 'relative block size-full overflow-hidden rounded-[12px] border border-line';
  const handler = onClick ?? (src ? view : undefined);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {handler ? (
        <button type="button" onClick={handler} className={cn(cls, 'transition active:scale-[0.97]')} aria-label={`Xem ảnh: ${label}`}>{inner}</button>
      ) : (
        <span className={cls} role="img" aria-label={`Ảnh mẫu: ${label}`}>{inner}</span>
      )}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Xóa ảnh" className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full bg-[#111827] text-white shadow ring-2 ring-surface">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Dãy ảnh cuộn ngang; bấm 1 ảnh mở cả dãy trong trình xem. `urls` là ảnh đã tải lên hoặc nhãn ảnh mẫu. */
export function PhotoStrip({ urls, at, size = 80, className }: { urls: string[]; at?: string | Date; size?: number; className?: string }) {
  const d = at ? new Date(at) : undefined;
  const list = urls.map((u, i) => ({ id: `${i}${u}`, label: u, at: d }));
  return (
    <div className={cn('-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none', className)}>
      {list.map((p) => <PhotoTile key={p.id} size={size} photo={p} gallery={list} />)}
    </div>
  );
}

export function PhotoPicker({ photos, onChange, max = 6, label = 'Ảnh', hint, required }: { photos: Photo[]; onChange: (p: Photo[]) => void; max?: number; label?: string; hint?: string; required?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const latest = useRef(photos);
  latest.current = photos;
  const [uploading, setUploading] = useState(0);
  const add = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, Math.max(0, max - latest.current.length - uploading));
    if (!list.length) return;
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const url = await uploadPhoto(f);
        const next = [...latest.current, { id: url, url, label: f.name || label, at: new Date() }];
        latest.current = next;
        onChange(next);
      } catch (e) {
        useToast.getState().push({ kind: 'error', text: e instanceof Error ? e.message : 'Tải ảnh thất bại' });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const room = photos.length + uploading < max;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-2">
          <Camera className="size-[18px]" aria-hidden /> {label}
        </span>
        <span className="num text-caption text-muted" aria-live="polite">
          {uploading ? `đang tải ${uploading} ảnh…` : photos.length ? `${photos.length}/${max}` : required ? 'bắt buộc' : 'tuỳ chọn'}
        </span>
      </div>
      <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1 pt-2 scrollbar-none">
        {photos.map((p) => (
          <PhotoTile key={p.id} photo={p} gallery={photos} onRemove={() => onChange(photos.filter((x) => x.id !== p.id))} />
        ))}
        {Array.from({ length: uploading }, (_, i) => (
          <span key={`up-${i}`} role="status" aria-label="Đang tải ảnh" className="grid size-[88px] shrink-0 place-items-center rounded-[12px] border border-line bg-surface-2">
            <span className="size-7 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-600" />
          </span>
        ))}
        {room && (
          <>
            <button type="button" onClick={() => camera.current?.click()} className="flex size-[88px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] border-2 border-dashed border-brand-600/50 bg-brand-50 text-brand-700 dark:text-brand-600" aria-label="Chụp ảnh">
              <Camera className="size-6" aria-hidden />
              <span className="text-caption font-semibold">Chụp</span>
            </button>
            <button type="button" onClick={() => library.current?.click()} className="flex size-[88px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] border-2 border-dashed border-line text-muted" aria-label="Chọn từ thư viện">
              <ImagePlus className="size-6" aria-hidden />
              <span className="text-caption font-semibold">Thư viện</span>
            </button>
          </>
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden data-photo-input="camera" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
        <input ref={library} type="file" accept="image/*,application/pdf" multiple hidden data-photo-input="library" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
      </div>
      {hint && <p className="text-caption text-muted">{hint}</p>}
    </div>
  );
}
