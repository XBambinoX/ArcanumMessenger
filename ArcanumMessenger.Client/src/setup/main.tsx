import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import DesktopSetupPage from "../pages/DesktopSetupPage";
import { isDesktop } from "../lib/platform";
import "../index.css";
// Side-effect import: applies the theme before the first paint.
import "../lib/theme";

// No router, no AuthProvider: there's no server to talk to yet.
if (isDesktop) {
    createRoot(document.getElementById("root")!).render(
        <StrictMode>
            <DesktopSetupPage />
        </StrictMode>,
    );
}
