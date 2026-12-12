import { useNavigate } from "react-router";
import DesktopShell from "../components/DesktopShell";
import styles from "../components/DesktopShell.module.css";
import { useLanguage } from "../lib/language";
import { desktop } from "../lib/platform";
import { DESKTOP_TRANSLATIONS } from "../lib/desktopTranslations";
import { WELCOME_TRANSLATIONS } from "../lib/welcomeTranslations";

// The desktop app's start screen: the web WelcomePage's carousel, particles
// and mouse glow are a landing page for people deciding whether to try
// Arcanum - someone who installed the app has already decided.
export default function DesktopWelcomePage() {
    const navigate = useNavigate();
    const language = useLanguage();
    const tr = WELCOME_TRANSLATIONS[language];
    const dtr = DESKTOP_TRANSLATIONS[language].welcome;

    const server = (
        <p className={styles.server}>
            {dtr.server}: <span className={styles.serverHost}>{location.host}</span>
            <button className={styles.serverChange} onClick={() => desktop?.changeServer()}>
                {dtr.change}
            </button>
        </p>
    );

    return (
        <DesktopShell hint={tr.welcomeCard.hint} footer={server}>
            <button className={styles.primary} onClick={() => navigate("/login")} autoFocus>
                {tr.common.signIn}
            </button>
            <button className={styles.secondary} onClick={() => navigate("/register")}>
                {tr.common.createAccount}
            </button>
        </DesktopShell>
    );
}
