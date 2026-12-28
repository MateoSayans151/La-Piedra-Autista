/** Fechas en castellano, sin depender del idioma del celular. */
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dos = (n: number) => String(n).padStart(2, "0");

export const momento = (texto: string) => new Date(texto.replace(" ", "T"));
export const hora = (f: Date) => `${dos(f.getHours())}:${dos(f.getMinutes())}`;
export const diaCorto = (f: Date) => `${DIAS[f.getDay()].slice(0, 3)} ${f.getDate()} ${MESES[f.getMonth()].slice(0, 3)}`;

/** "Lunes 28 de diciembre, 20:30" */
export function fechaLinda(texto: string | null | undefined): string {
  if (!texto) return "";
  const f = momento(texto);
  if (isNaN(f.getTime())) return "";
  const dia = DIAS[f.getDay()];
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${f.getDate()} de ${MESES[f.getMonth()]}, ${hora(f)}`;
}

/** Dentro de una semana, a la hora indicada. */
export function enUnaSemana(horas: number): Date {
  const f = new Date();
  f.setDate(f.getDate() + 7);
  f.setHours(horas, 0, 0, 0);
  return f;
}

/** Separa lo que viene de lo que ya pasó hace más de `horas`. Lo pasado queda del más nuevo al más viejo. */
export function separar<T extends { fecha: string }>(lista: T[], horas: number): [T[], T[]] {
  const corte = Date.now() - horas * 3600_000;
  return [lista.filter(x => momento(x.fecha).getTime() > corte), lista.filter(x => momento(x.fecha).getTime() <= corte).reverse()];
}
