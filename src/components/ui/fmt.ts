export const fmtT = (t: number) => {
  const s = Math.floor(t); const m = Math.floor(s / 60);
  return `T+${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const STATUS_STYLE: Record<string, string> = {
  online: 'bg-emerald-500/20 text-emerald-300', active: 'bg-amber-500/25 text-amber-300',
  warning: 'bg-red-500/25 text-red-300', offline: 'bg-slate-600/40 text-slate-400',
};
