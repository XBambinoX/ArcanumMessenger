
import { useEffect, useState } from "react";

export type Language = "en" | "uk" | "de";

const STORAGE_KEY = "language";
const LANGUAGES: Language[] = ["en", "uk", "de"];
const CHANGE_EVENT = "language-change";

const isLanguage = (value: string | null | undefined): value is Language =>
    (LANGUAGES as string[]).includes(value ?? "");

export function getLanguage(): Language {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
    const desktopDefault = window.arcanumDesktop?.prefs.language;
    return isLanguage(desktopDefault) ? desktopDefault : "en";
}

export function setLanguage(language: Language): void {
    localStorage.setItem(STORAGE_KEY, language);
    window.dispatchEvent(new CustomEvent<Language>(CHANGE_EVENT, { detail: language }));
    window.arcanumDesktop?.setLanguage(language);
}

// The desktop app's tray and right-click menus follow the page's language:
// tell it once on load, and on every change above.
window.arcanumDesktop?.setLanguage(getLanguage());

export function useLanguage(): Language {
    const [language, setLanguageState] = useState<Language>(getLanguage());

    useEffect(() => {
        const onChange = (e: Event) =>
            setLanguageState((e as CustomEvent<Language>).detail);
        window.addEventListener(CHANGE_EVENT, onChange);
        return () => window.removeEventListener(CHANGE_EVENT, onChange);
    }, []);

    return language;
}
