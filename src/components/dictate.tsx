import { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { Button } from '@/components/ui';
import { toast } from '@/store/toast';

/** Web Speech API — Chrome/Edge (Android, PC) và Safari iOS 14.5+. Không có thì ẩn nút (bàn phím điện thoại vẫn có micro). */
interface SpeechResult { isFinal: boolean; 0: { transcript: string } }
interface SpeechEvent { resultIndex: number; results: ArrayLike<SpeechResult> }
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const canDictate = () => !!recognitionCtor();

const ERRORS: Record<string, string> = {
  'not-allowed': 'Chưa cho phép dùng micro — mở cài đặt trình duyệt để bật',
  'service-not-allowed': 'Trình duyệt không cho dùng nhận giọng nói',
  network: 'Cần có mạng để nhận giọng nói',
  'audio-capture': 'Không tìm thấy micro',
};

/** Nút "Nói để ghi": nghe tiếng Việt, mỗi câu nói xong được nối vào ô nhập qua onText. */
export function DictateButton({ onText }: { onText: (text: string) => void }) {
  const [on, setOn] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => () => rec.current?.abort(), []);
  const Ctor = recognitionCtor();
  if (!Ctor) return null;

  const start = () => {
    const r = new Ctor();
    r.lang = 'vi-VN';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const t = res[0].transcript.trim();
        if (res.isFinal && t) cb.current(t);
      }
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') toast.error(ERRORS[e.error] ?? 'Không nhận được giọng nói');
    };
    r.onend = () => { rec.current = null; setOn(false); };
    try {
      r.start();
      rec.current = r;
      setOn(true);
    } catch {
      toast.error('Không bật được micro');
    }
  };

  return (
    <Button size="sm" variant={on ? 'danger' : 'ghost'} icon={Mic} aria-pressed={on} onClick={() => (on ? rec.current?.stop() : start())}>
      {on ? 'Dừng nghe' : 'Nói để ghi'}
    </Button>
  );
}

/** Nối câu mới vào văn bản hiện có. */
export const appendText = (prev: string, add: string) => (prev.trim() ? `${prev.trimEnd()} ${add}` : add.charAt(0).toUpperCase() + add.slice(1));
