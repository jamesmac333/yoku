import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

import { Mocks } from "./mocks/Mocks.tsx";
const mock = import.meta.env.DEV ? new URLSearchParams(location.search).get("mock") : null;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {mock ? <Mocks which={mock} /> : <App />}
  </StrictMode>,
);

// Saves the app on the device so the Home Screen version opens instantly (never your data)
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
