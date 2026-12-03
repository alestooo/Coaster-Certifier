import { mount } from "svelte";
import App from "./App.svelte";
import "./styles/tokens.css";
import "./app.css";
import "./styles/shared.css";
import "./styles/lists.css";
import "./styles/toggles.css";
import "./styles/credits.css";

const target = document.getElementById("app");

if (!target) {
  throw new Error("No se encontró el contenedor #app.");
}

export default mount(App, { target });