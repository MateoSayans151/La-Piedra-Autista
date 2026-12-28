import { useEffect, useRef, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from "react-native";
import { cambiar, hacer, verEstado } from "../estado";
import { usePaleta } from "../tema";
import { BotonTexto, Texto } from "./basicos";

type PropsDialogo = { titulo: string; alCerrar: () => void; children: ReactNode; si?: { texto: string; alTocar: () => void; apagado?: boolean; color?: string } };

/** Ventanita sobre la pantalla. Se cierra tocando afuera, con «Volver» o con el botón atrás. */
export function Dialogo({ titulo, alCerrar, children, si }: PropsDialogo) {
  const p = usePaleta();
  // Se anota como abierta para que el atrás del navegador la cierre. En Android lo hace onRequestClose.
  const cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;
  useEffect(() => {
    const esta = () => cerrar.current();
    cambiar({ dialogos: [...verEstado().dialogos, esta] });
    return () => cambiar({ dialogos: verEstado().dialogos.filter(d => d !== esta) });
  }, []);
  return (
    <Modal transparent animationType="fade" onRequestClose={alCerrar} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={e.fondo}>
          <Pressable style={StyleSheet.absoluteFill} onPress={alCerrar} accessibilityLabel="Cerrar" />
          <View style={[e.caja, { backgroundColor: p.panel }]} accessibilityViewIsModal>
            <Texto letra="grande">{titulo}</Texto>
            <View style={{ flexShrink: 1, gap: 10 }}>{children}</View>
            <View style={e.botones}>
              <BotonTexto texto="Volver" alTocar={alCerrar} />
              {si && <BotonTexto {...si} />}
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Pregunta antes de hacer algo que no se puede deshacer. */
export function Confirmar({ pregunta, detalle, si, alCerrar, que }: { pregunta: string; detalle: string; si: string; alCerrar: () => void; que: () => Promise<unknown> }) {
  const p = usePaleta();
  return (
    <Dialogo titulo={pregunta} alCerrar={alCerrar} si={{ texto: si, color: p.mal, alTocar: () => { alCerrar(); void hacer("confirmar", que); } }}>
      <Texto color={p.gris}>{detalle}</Texto>
    </Dialogo>
  );
}

const e = StyleSheet.create({
  fondo: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: "#00000088" },
  caja: { width: "100%", maxWidth: 420, maxHeight: "85%", borderRadius: 24, padding: 24, paddingBottom: 14, gap: 14 },
  botones: { flexDirection: "row", justifyContent: "flex-end", gap: 8 }
});
