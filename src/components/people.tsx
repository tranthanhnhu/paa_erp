import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Input } from './ui';

/**
 * Chọn người làm: bấm tên có sẵn, hoặc tự gõ tên người khác (người ngoài danh sách, làm thay, thời vụ…).
 * `single` → chỉ một người (vd người nhận dầu).
 */
export function PeoplePicker({ value, onChange, options, single, placeholder = 'Người khác: gõ tên rồi bấm Thêm' }: { value: string[]; onChange: (v: string[]) => void; options: string[]; single?: boolean; placeholder?: string }) {
  const [typed, setTyped] = useState('');
  const extra = value.filter((v) => !options.includes(v));
  const all = [...options, ...extra];
  const toggle = (n: string) => onChange(single ? (value.includes(n) ? [] : [n]) : value.includes(n) ? value.filter((x) => x !== n) : [...value, n]);
  const add = () => {
    const n = typed.trim().replace(/\s+/g, ' ');
    if (!n) return;
    const known = all.find((x) => x.toLowerCase() === n.toLowerCase());
    const name = known ?? n;
    onChange(single ? [name] : value.includes(name) ? value : [...value, name]);
    setTyped('');
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {all.map((n) => {
          const on = value.includes(n);
          const custom = !options.includes(n);
          return (
            <button key={n} type="button" aria-pressed={on} onClick={() => toggle(n)} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] font-semibold transition', on ? 'border-brand-600 bg-brand-50 text-brand-700 dark:text-brand-600' : 'border-line bg-surface text-ink-2')}>
              {n}
              {custom && on && <X className="size-4" aria-label={`Bỏ ${n}`} />}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder={placeholder} aria-label="Tên người khác" maxLength={60} enterKeyHint="done" />
        <Button type="button" variant="outline" icon={Plus} disabled={!typed.trim()} onClick={add}>Thêm</Button>
      </div>
    </div>
  );
}
