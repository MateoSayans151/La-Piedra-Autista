import { registerRootComponent } from "expo";
import "./src/avisos";   // define la tarea que corre con la app cerrada
import App from "@app/App";   // La Piedra o Dragones, según con cuál se compile (metro.config.js)

registerRootComponent(App);
