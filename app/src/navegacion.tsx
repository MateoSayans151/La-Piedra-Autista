import { useEffect, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BotonIcono, Texto } from "./componentes/basicos";
import { Esperando } from "./componentes/carga";
import { Icono, type NombreIcono } from "./componentes/iconos";
import { Mensajes } from "./componentes/Mensajes";
import { ParaCopiar } from "./componentes/ParaCopiar";
import { abrirMundo, actualizar, cambiar, ir, salirDeDnd, useEsDm, useEstado, useMundo, verEstado, volver, type Estado, type Pantalla } from "./estado";
import { useHistorial } from "./navegador";
import { Arcade, VerJuegoArcade, nombreDeJuego } from "./pantallas/arcade/Arcade";
import { Conectar } from "./pantallas/dnd/Conectar";
import { EditarMundo } from "./pantallas/dnd/EditarMundo";
import { EditarReunion } from "./pantallas/dnd/EditarReunion";
import { Fichas, VerFicha } from "./pantallas/dnd/Fichas";
import { Mesa } from "./pantallas/dnd/Mesa";
import { Mundos } from "./pantallas/dnd/Mundos";
import { Oraculo } from "./pantallas/dnd/Oraculo";
import { Reuniones } from "./pantallas/dnd/Reuniones";
import { SinDnd } from "./pantallas/dnd/SinDnd";
import { VerEntrada } from "./pantallas/dnd/VerEntrada";
import { VerGrupo } from "./pantallas/dnd/VerGrupo";
import { Reglamento, Wiki } from "./pantallas/dnd/Wiki";
import { EditarCasa } from "./pantallas/piedra/EditarCasa";
import { EditarIntegrante } from "./pantallas/piedra/EditarIntegrante";
import { EditarJuego } from "./pantallas/piedra/EditarJuego";
import { EditarMensaje } from "./pantallas/piedra/EditarMensaje";
import { Errores } from "./pantallas/piedra/Errores";
import { EditarJuntada } from "./pantallas/piedra/EditarJuntada";
import { Grupo } from "./pantallas/piedra/Grupo";
import { Juegos } from "./pantallas/piedra/Juegos";
import { Juntadas } from "./pantallas/piedra/Juntadas";
import { MiCuenta } from "./pantallas/piedra/MiCuenta";
import { VerIntegrante } from "./pantallas/piedra/VerIntegrante";
import { VerJuntada } from "./pantallas/piedra/VerJuntada";
import { usePaleta } from "./tema";

/** Toda la navegación está acá: para sumar una pantalla se agrega a `Pantalla` (estado.ts) y a estas dos funciones. */
function tituloDe(p: Pantalla): string {
  switch (p.tipo) {
    case "juntada": return "Juntada";
    case "editarJuntada": return p.juntada ? "Editar juntada" : "Nueva juntada";
    case "editarCasa": return p.casa ? "Editar casa" : "Nueva casa";
    case "editarJuego": return p.juego ? "Editar juego" : "Nuevo juego";
    case "integrante": return "Integrante";
    case "editarIntegrante": return "Editar datos";
    case "miCuenta": return "Mi cuenta";
    case "editarMensaje": return "Avisar al grupo";
    case "errores": return "Registro de errores";
    case "arcade": return nombreDeJuego(p.juego);
    case "editarMundo": return p.mundo ? "Editar mundo" : "Nuevo mundo";
    case "sumarMundo": return "Entrar a un mundo";
    case "oraculoReglas": return "Oráculo de reglas";
    case "reglamento": return "Reglamento";
    case "ficha": return "Ficha";
    case "entrada": return p.titulo;
    case "grupo": return p.grupo;
    case "editarReunion": return p.reunion ? "Editar reunión" : "Nueva reunión";
    case "mesa": return "Mesa";
    case "conectar": return "Conectar con Foundry";
  }
}

function contenidoDe(p: Pantalla): ReactNode {
  switch (p.tipo) {
    case "juntada": return <VerJuntada id={p.id} />;
    case "editarJuntada": return <EditarJuntada juntada={p.juntada} />;
    case "editarCasa": return <EditarCasa casa={p.casa} />;
    case "editarJuego": return <EditarJuego juego={p.juego} />;
    case "integrante": return <VerIntegrante id={p.id} />;
    case "editarIntegrante": return <EditarIntegrante integrante={p.integrante} />;
    case "miCuenta": return <MiCuenta />;
    case "editarMensaje": return <EditarMensaje />;
    case "errores": return <Errores />;
    case "arcade": return <VerJuegoArcade juego={p.juego} />;
    case "editarMundo": return <EditarMundo mundo={p.mundo} />;
    case "sumarMundo": return <SinDnd />;
    case "oraculoReglas": return <Oraculo />;
    case "reglamento": return <Reglamento />;
    case "ficha": return <VerFicha id={p.id} />;
    case "entrada": return <VerEntrada id={p.id} />;
    case "grupo": return <VerGrupo seccion={p.seccion} grupo={p.grupo} />;
    case "editarReunion": return <EditarReunion reunion={p.reunion} />;
    case "mesa": return <Mesa />;
    case "conectar": return <Conectar />;
  }
}

type Pestana = { nombre: string; icono: NombreIcono; contenido: () => ReactNode };

const pestanasPiedra: Pestana[] = [
  { nombre: "Juntadas", icono: "calendario", contenido: () => <Juntadas /> },
  { nombre: "Grupo", icono: "grupo", contenido: () => <Grupo /> },
  { nombre: "Juegos", icono: "dado", contenido: () => <Juegos /> },
  { nombre: "Arcade", icono: "arcade", contenido: () => <Arcade /> },   // su lugar es PESTANA_ARCADE
  { nombre: "D&D", icono: "d20", contenido: () => null }   // abre su propia sección
];
const pestanasDnd = (esDm: boolean): Pestana[] => [
  { nombre: "Reuniones", icono: "calendario", contenido: () => <Reuniones /> },
  { nombre: esDm ? "Personajes" : "Mi ficha", icono: "persona", contenido: () => <Fichas /> },
  { nombre: "Wiki", icono: "libro", contenido: () => <Wiki /> },
  { nombre: "Oráculo", icono: "oraculo", contenido: () => <Oraculo /> }
];

/** El botón atrás de Android y del navegador: cierra lo de arriba, vuelve a la primera pestaña, a la lista de mundos, a La Piedra y recién ahí sale de la app. */
function atras(): boolean {
  const { dialogos, pila, enDnd, mundo, pestana, pestanaDnd } = verEstado();
  if (dialogos.length) dialogos.at(-1)!();
  else if (pila.length) volver();
  else if (enDnd) { if (!mundo) salirDeDnd(); else if (pestanaDnd !== 0) cambiar({ pestanaDnd: 0 }); else abrirMundo(null); }
  else if (pestana !== 0) cambiar({ pestana: 0 });
  else return false;
  return true;
}
/** Cuántas veces se puede volver antes de salir de la app. Tiene que coincidir con lo que hace `atras`. */
const nivelDe = ({ dialogos, pila, enDnd, mundo, pestana, pestanaDnd }: Estado) =>
  dialogos.length + pila.length + (enDnd ? 1 + (mundo ? 1 + Number(pestanaDnd !== 0) : 0) : 0) + Number(pestana !== 0);

export function Navegacion() {
  const p = usePaleta();
  const bordes = useSafeAreaInsets();
  const { pila, enDnd, mundo, pestana, pestanaDnd } = useEstado(e => e);
  const enMundo = useMundo();
  const esDm = useEsDm();
  useEffect(() => { const s = BackHandler.addEventListener("hardwareBackPress", atras); return () => s.remove(); }, []);
  useHistorial(useEstado(nivelDe), atras);

  const pestanas = enDnd ? pestanasDnd(esDm) : pestanasPiedra;
  const actual = enDnd ? pestanaDnd : pestana;
  const arriba = pila.at(-1);
  const enLista = enDnd && !mundo;            // eligiendo mundo: ahí no hay pestañas
  const sinPestanas = enDnd && !enMundo;      // también mientras se averigua si puedo entrar al mundo de un aviso
  const titulo = arriba ? tituloDe(arriba) : sinPestanas ? "Mundos" : !enDnd && actual === 0 ? "La Piedra Autista" : pestanas[actual].nombre;
  const editando = arriba?.tipo.startsWith("editar") || arriba?.tipo === "arcade";   // ahí actualizar no sirve

  return (
    <View style={{ flex: 1, paddingLeft: bordes.left, paddingRight: bordes.right }}>
      <View style={[e.barra, { backgroundColor: p.barra, paddingTop: bordes.top + 4 }]}>
        {arriba ? <BotonIcono icono="atras" nombre="Volver" alTocar={volver} /> : enDnd && <BotonIcono icono="atras" nombre={enLista ? "Volver a La Piedra" : "Volver a los mundos"} alTocar={enLista ? salirDeDnd : () => abrirMundo(null)} />}
        <View style={{ flex: 1, marginHorizontal: arriba || enDnd ? 4 : 12 }}>
          <Texto letra="titulo" numberOfLines={1}>{titulo}</Texto>
          {enDnd && enMundo && <Texto letra="chico" color={p.acento} numberOfLines={1}>{enMundo.nombre}</Texto>}
        </View>
        {!editando && <BotonIcono icono="recargar" nombre="Actualizar" alTocar={actualizar} />}
        {!arriba && !enDnd && <BotonIcono icono="engranaje" nombre="Mi cuenta" alTocar={() => ir({ tipo: "miCuenta" })} />}
        {!arriba && enDnd && esDm && <BotonIcono icono="engranaje" nombre="Mesa" alTocar={() => ir({ tipo: "mesa" })} />}
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {/* Lo de abajo queda montado pero oculto: así, al volver, sigue donde estaba */}
        <View key={`${enDnd}-${mundo}-${actual}`} style={{ flex: 1, display: arriba ? "none" : "flex", paddingBottom: sinPestanas ? bordes.bottom : 0 }}>
          {enLista ? <Mundos /> : sinPestanas ? <Esperando /> : pestanas[actual].contenido()}
        </View>
        {pila.map((x, i) => (
          <View key={`${mundo}-${i}-${x.tipo}`} style={{ flex: 1, display: x === arriba ? "flex" : "none", paddingBottom: bordes.bottom }}>{contenidoDe(x)}</View>
        ))}
      </KeyboardAvoidingView>
      <Mensajes />
      <ParaCopiar />

      {!arriba && !sinPestanas && (
        <View style={[e.pestanas, { backgroundColor: p.panel, paddingBottom: bordes.bottom }]} accessibilityRole="tablist">
          {pestanas.map(({ nombre, icono }, i) => (
            <Pressable key={nombre} style={e.pestana} accessibilityRole="tab" accessibilityState={{ selected: i === actual }}
              onPress={() => enDnd ? cambiar({ pestanaDnd: i }) : i === 4 ? cambiar({ enDnd: true }) : cambiar({ pestana: i })}>
              {/* La clave la dibuja de nuevo al elegirla: si no, Android a veces la deja con las puntas cuadradas */}
              <View key={i === actual ? "elegida" : "no"} style={[e.pastilla, i === actual && { backgroundColor: p.elegido }]}><Icono nombre={icono} color={i === actual ? p.sobreElegido : p.gris} /></View>
              <Texto letra="chico" fuerte color={i === actual ? p.texto : p.gris} numberOfLines={1}>{nombre}</Texto>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const e = StyleSheet.create({
  barra: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4, paddingBottom: 4 },
  pestanas: { flexDirection: "row" },
  pestana: { flex: 1, alignItems: "center", gap: 4, paddingTop: 12, paddingBottom: 14 },
  pastilla: { width: 60, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }
});
