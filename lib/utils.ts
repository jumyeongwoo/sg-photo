// lib/utils.ts
export const formatDateTimeClean = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const weekDays = ['일', '월', '화', '수', '목', '금', '토'];
  const dayName = weekDays[d.getDay()];
  return `${Y}/${M}/${D} (${dayName}) ${H}:${m}`;
};

export const formatDateTimeWithSeconds = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${Y}/${M}/${D} ${H}:${m}:${s}`;
};

export const getRoleBadge = (role: string) => {
  switch (role) {
    case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
    case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
    default: return "bg-green-500/10 text-green-400 border-green-500/20";
  }
};