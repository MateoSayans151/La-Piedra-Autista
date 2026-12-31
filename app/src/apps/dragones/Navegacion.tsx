import { APP } from "@app/datos";
import type { ReactNode } from "react";
import { Esperando } from "../../componentes/carga";
import { abrirMundo, ir, useEsDm, useEstado, useMundo, type Pantalla } from "../../estado";
import { Marco, type Pestana } from "../../navegacion";
import { Conectar } from "../../pantallas/dnd/Conectar";
import { EditarMundo } from "../../pantallas/dnd/EditarMundo";
import { EditarReunion } from "../../pantallas/dnd/EditarReunion";
import { Entrar } from "../../pantallas/dnd/Entrar";
import { Fichas, VerFicha } from "../../pantallas/dnd/Fichas";
import { Invitar } from "../../pantallas/dnd/Invitar";
import { Mesa } from "../../pantallas/dnd/Mesa";
import { MiCuenta, MiNombre } from "../../pantallas/dnd/MiCuenta";
import { Mundos } from "../../pantallas/dnd/Mundos";
import { Oraculo } from "../../pantallas/dnd/Oraculo";
import { Reuniones } from "../../pantallas/dnd/Reuniones";
import { VerEntrada } from "../../pantallas/dnd/VerEntrada";
import { VerGrupo } from "../../pantallas/dnd/VerGrupo";
import { Reglamento, Wiki } from "../../pantallas/dnd/Wiki";
import { Errores } from "../../pantallas/Errores";

/** Toda la navegación de Dragones está acá: para sumar una pantalla se agrega a `Pantalla` (estado.ts) y a estas dos funciones. */
function tituloDe(p: Pantalla): string | undefined {
  switch (p.tipo) {
    case "miCuenta": return "Mi cuenta";
    case "miNombre": return "Mi nombre";
    case "errores": return "Registro de errores";
    case "editarMundo": return p.mundo ? "Editar mundo" : "Nuevo mundo";
    case "sumarMundo": return "Entrar a un mundo";
    case "oraculoReglas": return "Oráculo de reglas";
    case "reglamento": return "Reglamento";
    case "ficha": return "Ficha";
    case "entrada": return p.titulo;
    case "grupo": return p.grupo;
    case "editarReunion": return p.reunion ? "Editar reunión" : "Nueva reunión";
    case "mesa": return "Mesa";
    case "invitar": return "Invitar jugadores";
    case "conectar": return "Conectar con Foundry";
  }
}

function contenidoDe(p: Pantalla): ReactNode {
  switch (p.tipo) {
    case "miCuenta": return <MiCuenta />;
    case "miNombre": return <MiNombre mundo={p.mundo} />;
    case "errores": return <Errores />;
    case "editarMundo": return <EditarMundo mundo={p.mundo} />;
    case "sumarMundo": return <Entrar />;
    case "oraculoReglas": return <Oraculo />;
    case "reglamento": return <Reglamento />;
    case "ficha": return <VerFicha id={p.id} />;
    case "entrada": return <VerEntrada id={p.id} />;
    case "grupo": return <VerGrupo seccion={p.seccion} grupo={p.grupo} />;
    case "editarReunion": return <EditarReunion reunion={p.reunion} />;
    case "mesa": return <Mesa />;
    case "invitar": return <Invitar />;
    case "conectar": return <Conectar />;
  }
}

const pestanasDe = (esDm: boolean): Pestana[] => [
  { nombre: "Reuniones", icono: "calendario", contenido: () => <Reuniones /> },
  { nombre: esDm ? "Personajes" : "Mi ficha", icono: "persona", contenido: () => <Fichas /> },
  { nombre: "Wiki", icono: "libro", contenido: () => <Wiki /> },
  { nombre: "Oráculo", icono: "oraculo", contenido: () => <Oraculo /> }
];

/** La lista de mundos y, al abrir uno, sus pestañas. */
export function Navegacion() {
  const elegido = useEstado(e => e.mundo), pestana = useEstado(e => e.pestana);
  const mundo = useMundo(), esDm = useEsDm();
  const comun = { tituloDe, contenidoDe };
  if (!elegido) return <Marco {...comun} titulo={APP.nombre} pestanas={[]} sinPestanas={<Mundos />} boton={{ icono: "engranaje", nombre: "Mi cuenta", alTocar: () => ir({ tipo: "miCuenta" }) }} />;

  const pestanas = pestanasDe(esDm);
  const volverA = { icono: "atras" as const, nombre: "Volver a los mundos", alTocar: () => abrirMundo(null) };
  // Sin `mundo` todavía se está averiguando si puedo entrar: pasa al tocar un aviso
  if (!mundo) return <Marco {...comun} titulo="Mundos" volverA={volverA} pestanas={pestanas} sinPestanas={<Esperando />} />;
  return <Marco {...comun} titulo={pestanas[pestana].nombre} detalle={mundo.nombre} volverA={volverA} pestanas={pestanas}
    boton={esDm ? { icono: "engranaje", nombre: "Mesa", alTocar: () => ir({ tipo: "mesa" }) } : null} />;
}
