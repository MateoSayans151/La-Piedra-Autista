/** 4500 → "$4.500" */
export const plata = (n: number) => `$${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;

/** Solo números, hasta 8 cifras. */
export const soloNumeros = (t: string) => t.replace(/\D/g, "").slice(0, 8);

/** Lo que sale por persona si juegan todos, redondeado para arriba. */
export const porCadaUno = (total: number, lado: number) => Math.ceil(total / (lado * 2));
