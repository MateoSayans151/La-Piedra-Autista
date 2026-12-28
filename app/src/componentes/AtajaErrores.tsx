import { Component, type ReactNode } from "react";
import { View } from "react-native";
import { anotarError } from "../errores";
import { Boton, Texto } from "./basicos";

/** Si una pantalla falla, muestra esto en vez de cerrar la app, y anota el error. Con `callado`, lo que falló desaparece y listo. */
export class AtajaErrores extends Component<{ children: ReactNode; callado?: boolean }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(e: Error, info: { componentStack?: string | null }) { anotarError("pantalla", e, `${e.stack ?? ""}\n${info.componentStack ?? ""}`); }
  render() {
    if (!this.state.fallo) return this.props.children;
    if (this.props.callado) return null;
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16 }}>
        <Texto letra="grande">Algo salió mal</Texto>
        <Texto>El error quedó anotado. Probá de nuevo.</Texto>
        <Boton texto="Volver a intentar" alTocar={() => this.setState({ fallo: false })} />
      </View>
    );
  }
}
