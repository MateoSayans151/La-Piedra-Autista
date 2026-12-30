import { APP } from "@app/datos";
import type { ReactNode } from "react";
import { ir, useEstado, type Pantalla } from "../../estado";
import { Marco, type Pestana } from "../../navegacion";
import { Arcade, VerJuegoArcade, nombreDeJuego } from "../../pantallas/arcade/Arcade";
import { Lobo } from "../../pantallas/lobo";
import { Errores } from "../../pantallas/Errores";
import { Album } from "../../pantallas/piedra/Album";
import { Albumes } from "../../pantallas/piedra/Albumes";
import { EditarCasa } from "../../pantallas/piedra/EditarCasa";
import { EditarIntegrante } from "../../pantallas/piedra/EditarIntegrante";
import { EditarJuego } from "../../pantallas/piedra/EditarJuego";
import { EditarJuntada } from "../../pantallas/piedra/EditarJuntada";
import { EditarMensaje } from "../../pantallas/piedra/EditarMensaje";
import { Grupo } from "../../pantallas/piedra/Grupo";
import { Juegos } from "../../pantallas/piedra/Juegos";
import { Juntadas } from "../../pantallas/piedra/Juntadas";
import { MiCuenta } from "../../pantallas/piedra/MiCuenta";
import { VerFoto } from "../../pantallas/piedra/VerFoto";
import { VerIntegrante } from "../../pantallas/piedra/VerIntegrante";
import { VerJuntada } from "../../pantallas/piedra/VerJuntada";

/** Toda la navegación de La Piedra está acá: para sumar una pantalla se agrega a `Pantalla` (estado.ts) y a estas dos funciones. */
function tituloDe(p: Pantalla): string | undefined {
  switch (p.tipo) {
    case "juntada": return "Juntada";
    case "editarJuntada": return p.juntada ? "Editar juntada" : "Nueva juntada";
    case "album": return "Fotos";
    case "foto": return "Foto";
    case "albumes": return "Álbumes";
    case "editarCasa": return p.casa ? "Editar casa" : "Nueva casa";
    case "editarJuego": return p.juego ? "Editar juego" : "Nuevo juego";
    case "integrante": return "Integrante";
    case "editarIntegrante": return "Editar datos";
    case "miCuenta": return "Mi cuenta";
    case "editarMensaje": return "Avisar al grupo";
    case "errores": return "Registro de errores";
    case "arcade": return nombreDeJuego(p.juego);
    case "lobo": return "Hombre Lobo";
  }
}

function contenidoDe(p: Pantalla): ReactNode {
  switch (p.tipo) {
    case "juntada": return <VerJuntada id={p.id} />;
    case "editarJuntada": return <EditarJuntada juntada={p.juntada} />;
    case "album": return <Album juntada={p.juntada} />;
    case "foto": return <VerFoto juntada={p.juntada} id={p.id} />;
    case "albumes": return <Albumes />;
    case "editarCasa": return <EditarCasa casa={p.casa} />;
    case "editarJuego": return <EditarJuego juego={p.juego} />;
    case "integrante": return <VerIntegrante id={p.id} />;
    case "editarIntegrante": return <EditarIntegrante integrante={p.integrante} />;
    case "miCuenta": return <MiCuenta />;
    case "editarMensaje": return <EditarMensaje />;
    case "errores": return <Errores />;
    case "arcade": return <VerJuegoArcade juego={p.juego} />;
    case "lobo": return <Lobo />;
  }
}

const pestanas: Pestana[] = [
  { nombre: "Juntadas", icono: "calendario", contenido: () => <Juntadas /> },
  { nombre: "Grupo", icono: "grupo", contenido: () => <Grupo /> },
  { nombre: "Juegos", icono: "dado", contenido: () => <Juegos /> },
  { nombre: "Arcade", icono: "arcade", contenido: () => <Arcade /> }   // su lugar es PESTANA_ARCADE
];

export function Navegacion() {
  const pestana = useEstado(e => e.pestana);
  return <Marco titulo={pestana === 0 ? APP.nombreEntero : pestanas[pestana].nombre} pestanas={pestanas} tituloDe={tituloDe} contenidoDe={contenidoDe}
    boton={{ icono: "engranaje", nombre: "Mi cuenta", alTocar: () => ir({ tipo: "miCuenta" }) }} />;
}
