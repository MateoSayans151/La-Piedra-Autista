import { useEffect, useRef } from "react";
import { View } from "react-native";
import type { PropsZona, Toque } from "./toque";

/* Lo mismo que toque.tsx, para el navegador. */

export type { PropsZona, Toque };
export const ahora = () => performance.now();

export function ZonaToque({ alBajar, alMover, nombre, children, style }: PropsZona) {
  const zona = useRef<React.ComponentRef<typeof View>>(null);
  const hacer = useRef({ alBajar, alMover });
  hacer.current = { alBajar, alMover };
  useEffect(() => {
    const e = zona.current as unknown as HTMLElement;
    const toque = (x: PointerEvent): Toque => ({ x: x.clientX, y: x.clientY, t: x.timeStamp });
    let apretado = false;
    const bajar = (x: PointerEvent) => { if (x.button !== 0) return; apretado = true; e.setPointerCapture(x.pointerId); hacer.current.alBajar?.(toque(x)); };
    const mover = (x: PointerEvent) => { if (apretado) hacer.current.alMover?.(toque(x)); };
    const soltar = () => { apretado = false; };
    // Sin esto, deslizar desde el borde del iPhone dispara el «atrás» del navegador, y dejar apretado abre la lupa
    const frenar = (x: Event) => { if (x.cancelable) x.preventDefault(); };
    e.addEventListener("pointerdown", bajar); e.addEventListener("pointermove", mover); e.addEventListener("pointerup", soltar); e.addEventListener("pointercancel", soltar);
    for (const tipo of ["touchstart", "touchmove", "contextmenu"]) e.addEventListener(tipo, frenar, { passive: false });
    return () => {
      e.removeEventListener("pointerdown", bajar); e.removeEventListener("pointermove", mover); e.removeEventListener("pointerup", soltar); e.removeEventListener("pointercancel", soltar);
      for (const tipo of ["touchstart", "touchmove", "contextmenu"]) e.removeEventListener(tipo, frenar);
    };
  }, []);
  return <View ref={zona} accessibilityLabel={nombre} style={[style, { touchAction: "none", userSelect: "none" } as object]}>{children}</View>;
}

/** Llama con cada tecla. Si devuelve true, la tecla no hace nada más (por ejemplo, mover la página). */
export function useTeclas(alApretar: (tecla: string) => boolean | void) {
  const hacer = useRef(alApretar);
  hacer.current = alApretar;
  useEffect(() => {
    const apretar = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const boton = (e.key === "Enter" || e.key === " ") && (e.target as HTMLElement).closest?.("button, a, [role=button], [role=tab]");
      if (!boton && hacer.current(e.key)) e.preventDefault();
    };
    addEventListener("keydown", apretar);
    return () => removeEventListener("keydown", apretar);
  }, []);
}
