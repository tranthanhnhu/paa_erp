export { clsx as cn } from 'clsx';

/** Deterministic PRNG (mulberry32) so mock data is identical on every load. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sum<T>(arr: readonly T[], f: (x: T) => number): number {
  let s = 0;
  for (const x of arr) s += f(x);
  return s;
}

export function groupBy<T, K extends string | number>(arr: readonly T[], f: (x: T) => K): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const x of arr) (out[f(x)] ||= []).push(x);
  return out;
}

export function round(v: number, d = 0) {
  const p = 10 ** d;
  return Math.round(v * p) / p;
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

let idc = 0;
export function uid(prefix = 'id') {
  idc += 1;
  return `${prefix}-${Date.now().toString(36)}-${idc}`;
}

/** Light haptic feedback where supported (spec §2.7 "rung nhẹ"). */
export function haptic(ms = 12) {
  try {
    (globalThis.navigator as { vibrate?: (ms: number) => boolean } | undefined)?.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}
