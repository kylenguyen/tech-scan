import "@govtechsg/sgds-web-component/themes/day.css";
import "@govtechsg/sgds-web-component/css/fouc.css";
import "@fontsource-variable/public-sans/index.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
