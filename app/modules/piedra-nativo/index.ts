import { requireNativeModule } from "expo";

type PiedraNativo = {
  esPrueba: boolean;
  leerSesionVieja(): Record<string, string>;
  borrarSesionVieja(): void;
  bateriaFrenada(): boolean;
  pedirBateria(): void;
  copiar(texto: string): void;
};

export default requireNativeModule<PiedraNativo>("PiedraNativo");
