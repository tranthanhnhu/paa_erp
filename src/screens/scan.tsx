import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Beef, CameraOff, Keyboard, Lock, Printer, QrCode, ScanLine, X } from 'lucide-react';
import { useApp, usePerms } from '@/store/app';
import { hasModule } from '@/lib/permissions';
import { PENS, PEN, STAGE, STAGES } from '@/mock/herd';
import { WAREHOUSES } from '@/mock/warehouse';
import { isLocked, liveAnimals, lockDaysLeft } from '@/lib/derive';
import { fmtDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Button, Callout, Card, Chip, ChipGroup, EmptyState, Input } from '@/components/ui';
import { toast } from '@/store/toast';

// ===================== Nội dung tem QR =====================
// Tem in ra chứa chữ ngắn để quét được cả khi in mờ: "PAA-0380" (bò), "K2" (khu chuồng), "KHO:TA-CAM" (mặt hàng).
type Target = { kind: 'animal'; id: string } | { kind: 'path'; to: string };

function parseCode(raw: string, animals: { id: string; earTag: string }[], itemIds: Set<string>): Target | null {
  let t = raw.trim();
  const hash = t.indexOf('#/');
  if (hash >= 0) {
    // Tem dạng đường dẫn app: chỉ chấp nhận trang nội bộ (chặn mã QR lạ dẫn đi nơi khác).
    const to = t.slice(hash + 1);
    return /^\/(herd|warehouse|vet|crop|feed)\/[\w-]+(\/[\w-]+)*$/.test(to) ? { kind: 'path', to } : null;
  }
  t = t.toUpperCase();
  if (/^K[1-9]$/.test(t) && PEN[t]) return { kind: 'path', to: `/herd/pens/${t}` };
  if (t.startsWith('KHO:')) {
    const id = raw.trim().slice(4);
    return itemIds.has(id) ? { kind: 'path', to: `/warehouse/item/${id}` } : null;
  }
  const digits = t.replace(/\D/g, '');
  const a = animals.find((x) => x.earTag === t || (digits && x.earTag === `PAA-${digits.padStart(4, '0')}`));
  return a ? { kind: 'animal', id: a.id } : null;
}

// ===================== Bộ đọc QR từ camera =====================
type Decoder = (frame: HTMLCanvasElement) => Promise<string | null>;

async function makeDecoder(): Promise<Decoder> {
  const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): { detect(s: CanvasImageSource): Promise<{ rawValue: string }[]> }; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (BD && (await BD.getSupportedFormats?.().then((f) => f.includes('qr_code'), () => false))) {
    const det = new BD({ formats: ['qr_code'] });
    return async (c) => (await det.detect(c))[0]?.rawValue ?? null;
  }
  const { default: jsQR } = await import('jsqr');
  return async (c) => {
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const img = ctx.getImageData(0, 0, c.width, c.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
}

type CamState = 'starting' | 'on' | 'denied' | 'unsupported' | 'error';

function useQrCamera(active: boolean, onCode: (code: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CamState>('starting');
  const cb = useRef(onCode);
  cb.current = onCode;
  useEffect(() => {
    if (!active) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { setState('unsupported'); return; }
    let stream: MediaStream | null = null;
    let stop = false;
    let timer = 0;
    const canvas = document.createElement('canvas');
    setState('starting');
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
        if (stop) return;
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const decode = await makeDecoder();
        setState('on');
        const tick = async () => {
          if (stop) return;
          if (v.videoWidth) {
            const scale = Math.min(1, 800 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            canvas.getContext('2d', { willReadFrequently: true })!.drawImage(v, 0, 0, canvas.width, canvas.height);
            const code = await decode(canvas).catch(() => null);
            if (code && !stop) { cb.current(code); return; }
          }
          timer = window.setTimeout(() => void tick(), 180);
        };
        void tick();
      } catch (e) {
        if (stop) return;
        const name = (e as { name?: string }).name;
        setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'unsupported' : 'error');
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active]);
  return { video, state };
}

const CAM_MSG: Record<Exclude<CamState, 'on' | 'starting'>, string> = {
  denied: 'Chưa cho phép dùng camera. Bấm biểu tượng ổ khóa trên thanh địa chỉ → cho phép Camera, rồi mở lại.',
  unsupported: 'Máy hoặc trình duyệt này không mở được camera (cần https). Nhập tay số thẻ bên dưới.',
  error: 'Không mở được camera. Thử đóng ứng dụng khác đang dùng camera rồi mở lại.',
};

// ===================== A07 — Quét thẻ tai / QR =====================
export function Scan() {
  const navigate = useNavigate();
  const s = useApp();
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<string | null>(null);
  const itemIds = useMemo(() => new Set(s.items.map((i) => i.id)), [s.items]);

  const resolve = (raw: string, fromCamera = false) => {
    const t = parseCode(raw, s.animals, itemIds);
    if (!t) {
      toast.error(`Không tìm thấy “${raw.slice(0, 40)}”`);
      return false;
    }
    navigator.vibrate?.(40);
    if (t.kind === 'path') navigate(t.to, { replace: fromCamera });
    else setFound(t.id);
    return true;
  };
  const scanning = !found && !manual;
  const lastBad = useRef('');
  const { video, state } = useQrCamera(scanning, (c) => {
    if (c === lastBad.current) return;
    if (!resolve(c, true)) lastBad.current = c;
  });

  const a = found ? s.animals.find((x) => x.id === found) : null;
  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-[#0b0f0c] text-white">
      <div className="flex items-center gap-2 p-2 pt-[calc(8px+env(safe-area-inset-top))]">
        <button type="button" onClick={() => navigate(-1)} aria-label="Đóng" className="grid size-12 place-items-center rounded-full bg-white/10"><X className="size-6" /></button>
        <h1 className="flex-1 text-center text-[18px] font-bold">Quét thẻ tai / mã QR</h1>
        <Link to="/herd/qr" aria-label="In tem QR" className="grid size-12 place-items-center rounded-full bg-white/10"><Printer className="size-5" /></Link>
      </div>
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        <video ref={video} playsInline muted className={cn('absolute inset-0 size-full object-cover', state === 'on' && scanning ? 'opacity-100' : 'opacity-0')} />
        <div className={cn('absolute inset-0', state === 'on' && scanning ? 'bg-black/25' : 'bg-[radial-gradient(ellipse_at_center,#1f2a22_0%,#0b0f0c_70%)]')} />
        {state === 'denied' || state === 'unsupported' || state === 'error' ? (
          <div className="relative mx-6 max-w-sm space-y-2 text-center">
            <CameraOff className="mx-auto size-10 text-white/60" />
            <p className="text-[15px] text-white/85">{CAM_MSG[state]}</p>
          </div>
        ) : (
          <div className="relative size-[min(72vw,320px)]">
            {['left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl', 'right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl', 'left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl', 'right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl'].map((c) => <span key={c} className={cn('absolute size-12 border-green-400', c)} />)}
            {scanning && state === 'on' && <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse-dot bg-green-400 shadow-[0_0_16px_4px_rgba(74,222,128,.6)]" />}
            {state === 'starting' && <ScanLine className="absolute inset-0 m-auto size-16 text-white/20" />}
          </div>
        )}
        {state !== 'denied' && state !== 'unsupported' && state !== 'error' && (
          <p className="absolute bottom-6 px-6 text-center text-[15px] text-white/80 [text-shadow:0_1px_4px_rgba(0,0,0,.6)]">
            {!scanning ? 'Đã nhận diện' : state === 'starting' ? 'Đang mở camera…' : 'Đưa tem QR (thẻ tai, khu chuồng, kệ kho) vào khung'}
          </p>
        )}
      </div>
      <div className="space-y-3 rounded-t-[22px] bg-surface p-4 pb-[calc(16px+env(safe-area-inset-bottom))] text-ink">
        {a ? (
          <>
            {isLocked(a) && (
              <div className="flex items-center gap-2 rounded-[12px] bg-danger px-3 py-2.5 font-semibold text-white" role="alert">
                <Lock className="size-5 shrink-0" /> Đang khóa xuất bán — ngừng thuốc đến {fmtDate(a.withdrawalUntil!)} (còn {lockDaysLeft(a)} ngày)
              </div>
            )}
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-full bg-[#92400E1F] text-[#92400E]"><Beef className="size-6" /></span>
              <div className="flex-1">
                <p className="text-h2">{a.earTag}</p>
                <p className="text-[14px] text-muted">{PEN[a.penId].code} · {STAGE[a.stage].short} · {a.currentWeight} kg</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => { setFound(null); lastBad.current = ''; }}>Quét tiếp</Button>
              <Button onClick={() => navigate(`/herd/animals/${a.id}`)}>Mở hồ sơ</Button>
            </div>
          </>
        ) : manual ? (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); resolve(code); }}>
            <Input autoFocus inputMode="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="0380, PAA-0380, K2…" className="flex-1" aria-label="Số thẻ tai hoặc mã" />
            <Button type="submit">Mở</Button>
            <Button type="button" variant="ghost" onClick={() => setManual(false)} aria-label="Quay lại quét"><ScanLine className="size-5" /></Button>
          </form>
        ) : (
          <>
            <Button variant="outline" block icon={Keyboard} onClick={() => setManual(true)}>Nhập tay số thẻ</Button>
            {s.demoMode && (
              <div className="flex flex-wrap gap-2">
                <span className="w-full text-caption text-muted">Thử nhanh (demo):</span>
                {['K2', 'PAA-0380', 'PAA-0052'].map((c) => <Chip key={c} onClick={() => resolve(c)}>{c}</Chip>)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ===================== In tem QR =====================
type LabelKind = 'pen' | 'animal' | 'item';
interface Label { code: string; title: string; sub: string }

function QrSvg({ text }: { text: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    void import('qrcode').then((q) => q.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })).then((x) => live && setSvg(x));
    return () => { live = false; };
  }, [text]);
  // SVG do thư viện qrcode tạo từ chuỗi mã của chính app (không phải dữ liệu người dùng tự do).
  return <span className="block aspect-square w-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function QrLabels({ initial = 'pen' }: { initial?: LabelKind }) {
  const s = useApp();
  const p = usePerms();
  const kinds = ([{ value: 'pen', label: 'Khu chuồng' }, { value: 'animal', label: 'Bò theo nhóm' }, { value: 'item', label: 'Mặt hàng kho' }] as const).filter((k) => hasModule(p, k.value === 'item' ? 'warehouse' : 'herd'));
  const [kind, setKind] = useState<LabelKind>(initial);
  const [stage, setStage] = useState<string>(STAGES[0].code);
  const [wh, setWh] = useState<string>(WAREHOUSES[0].code);
  const labels: Label[] =
    kind === 'pen'
      ? PENS.map((p) => ({ code: p.id, title: p.code, sub: p.zoneName.split('— ')[1] ?? p.type }))
      : kind === 'animal'
        ? liveAnimals(s.animals).filter((a) => a.stage === stage).map((a) => ({ code: a.earTag, title: a.earTag, sub: `${STAGE[a.stage].short} · ${PEN[a.penId].code}` }))
        : s.items.filter((i) => i.wh === wh).map((i) => ({ code: `KHO:${i.id}`, title: i.name, sub: `${i.id} · ${i.unit}` }));
  return (
    <Page title="In tem QR" subtitle="Dán ở khu chuồng, thẻ tai, kệ kho — quét bằng nút Quét" back wide>
      <Card className="space-y-3 p-4">
        {kinds.length > 1 && <ChipGroup value={kind} onChange={setKind} options={[...kinds]} />}
        {kind === 'animal' && <ChipGroup scroll value={stage} onChange={setStage} options={STAGES.map((x) => ({ value: x.code, label: x.short }))} />}
        {kind === 'item' && <ChipGroup value={wh} onChange={setWh} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.name.replace('Kho ', '') }))} />}
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={Printer} disabled={!labels.length} onClick={() => window.print()}>In {labels.length} tem</Button>
          <span className="text-caption text-muted">Khổ A4, 4 tem mỗi hàng. Nên ép plastic hoặc in giấy decal chống nước.</span>
        </div>
      </Card>
      {kind === 'animal' && labels.length > 60 && <Callout tone="info" icon={QrCode}>Nhóm này có {labels.length} con — máy in sẽ ra khoảng {Math.ceil(labels.length / 24)} trang.</Callout>}
      {labels.length ? (
        <div id="print-area" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4">
          {labels.map((l) => (
            <div key={l.code} className="break-inside-avoid rounded-[14px] border border-line bg-white p-3 text-center text-[#111827]">
              <QrSvg text={l.code} />
              <p className="mt-1 truncate text-[17px] font-bold">{l.title}</p>
              <p className="truncate text-[12px] text-[#4b5563]">{l.sub}</p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState icon={QrCode} title="Không có gì để in" />
      )}
    </Page>
  );
}
