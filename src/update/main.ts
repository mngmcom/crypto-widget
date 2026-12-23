import { mount } from "svelte";
import "../styles/theme.css";
import Update from "./Update.svelte";

const app = mount(Update, { target: document.getElementById("app")! });

export default app;
