/**
 * Data de nascimento lida da CIN pelo OCR (A3.6, DEC-022). O texto do OCR e a data existem só
 * em memória durante a verificação; daqui sai apenas "maior/menor de 18" ou "não achei".
 *
 * Na CIN (modelo oficial), o rótulo é "Data de Nascimento / Date of Birth" e a data vem em
 * números ("DD / MM / AAAA"); emissão e validade usam o mês por extenso ("DD / MMM / AAAA").
 */
export type BirthDate = { year: number; month: number; day: number };

const DATE = /(\d{1,2})\s*[/.\-|]\s*(\d{1,2})\s*[/.\-|]\s*(\d{4})/g;

function valid(d: BirthDate, today: BirthDate): boolean {
  if (d.month < 1 || d.month > 12 || d.day < 1) return false;
  const days = new Date(Date.UTC(d.year, d.month, 0)).getUTCDate();
  if (d.day > days) return false;
  if (d.year < 1900) return false;
  return compare(d, today) <= 0;
}

function compare(a: BirthDate, b: BirthDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

function datesIn(text: string, today: BirthDate): Array<{ date: BirthDate; index: number }> {
  const found: Array<{ date: BirthDate; index: number }> = [];
  for (const m of text.matchAll(DATE)) {
    const date = { day: Number(m[1]), month: Number(m[2]), year: Number(m[3]) };
    if (valid(date, today)) found.push({ date, index: m.index ?? 0 });
  }
  return found;
}

/**
 * Data de nascimento: a primeira data numérica depois do rótulo "nascimento" (até 120 caracteres);
 * sem rótulo legível, a data numérica mais antiga do documento. Null se não houver.
 */
export function birthDateFromText(text: string, today: BirthDate): BirthDate | null {
  const dates = datesIn(text, today);
  if (!dates.length) return null;
  const label = /nasc|birth/i.exec(text);
  if (label) {
    const after = dates.find((d) => d.index >= label.index && d.index - label.index <= 120);
    if (after) return after.date;
  }
  return dates.reduce((oldest, d) => (compare(d.date, oldest.date) < 0 ? d : oldest)).date;
}

/** Data de hoje no fuso da North (Brasília). */
export function todayInBrazil(now = new Date()): BirthDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** Idade completa em anos na data `today`. */
export function ageOn(birth: BirthDate, today: BirthDate): number {
  let age = today.year - birth.year;
  if (today.month < birth.month || (today.month === birth.month && today.day < birth.day)) age--;
  return age;
}
