import { env } from './env';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.timeZone,
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Giờ hiện tại tại trang trại: { today: 'YYYY-MM-DD', time: 'HH:mm', now: 'YYYY-MM-DDTHH:mm' } */
export function farmClock(d = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`;
  const time = `${p.hour}:${p.minute}`;
  return { today, time, now: `${today}T${time}` };
}
