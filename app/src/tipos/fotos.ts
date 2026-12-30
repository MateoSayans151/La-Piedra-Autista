/** Lo que devuelven las funciones de 10-fotos.sql. */
export type Foto = { id: string; autor: string | null; mia: boolean; borrable: boolean; creado: string; ancho: number; alto: number };
/** `subir`: null si se pueden subir fotos; si no, por qué no. */
export type AlbumJuntada = { id: string; titulo: string; fecha: string; subir: string | null; fotos: Foto[] };
export type ResumenAlbum = { id: string; titulo: string; fecha: string; cuantas: number; tapa: string };
