import { useNavigate } from "react-router";
import styles from "./DesktopWelcomePage.module.css";
import LanguageSwitcher from "../components/LanguageSwitcher";
import ThemeSwitcher from "../components/ThemeSwitcher";
import { useLanguage } from "../lib/language";
import { WELCOME_TRANSLATIONS } from "../lib/welcomeTranslations";

// The desktop app's start screen: the web WelcomePage's carousel, particles
// and mouse glow are a landing page for people deciding whether to try
// Arcanum - someone who installed the app has already decided.
export default function DesktopWelcomePage() {
    const navigate = useNavigate();
    const tr = WELCOME_TRANSLATIONS[useLanguage()];

    return (
        <div className={styles.root}>
            <main className={styles.center}>
                <img src="/logo.svg" alt="" className={styles.logo} />
                <h1 className={styles.name}>Arcanum</h1>
                <p className={styles.sub}>Messenger</p>
                <p className={styles.hint}>{tr.welcomeCard.hint}</p>

                <div className={styles.buttons}>
                    <button className={styles.primary} onClick={() => navigate("/login")} autoFocus>
                        {tr.common.signIn}
                    </button>
                    <button className={styles.secondary} onClick={() => navigate("/register")}>
                        {tr.common.createAccount}
                    </button>
                </div>
            </main>

            <footer className={styles.footer}>
                <LanguageSwitcher />
                <ThemeSwitcher />
            </footer>
        </div>
    );
}
