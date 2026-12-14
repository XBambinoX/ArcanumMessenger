import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";
import "./index.css";
import "./desktopAuth.css";
// Side-effect import: applies the stored theme's data-theme attribute
// before the first paint, so there's no flash of the wrong theme.
import "./lib/theme";

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </StrictMode>,
);
