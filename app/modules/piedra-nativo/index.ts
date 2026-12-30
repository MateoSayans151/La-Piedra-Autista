import { requireNativeModule } from "expo";

type PiedraNativo = {
  esPrueba: boolean;
  leerSesionVieja(): Record<string, string>;
  borrarSesionVieja(): void;
  bateriaFrenada(): boolean;
  pedirBateria(): void;
  copiar(texto: string): void;
  pantallaEncendida?(encendida: boolean): void;
};

export default requireNativeModule<PiedraNativo>("PiedraNativo");
