import type { Language } from "./language";
import type { ServerError } from "./platform";

export interface DesktopTranslation {
    setup: {
        hint: string;
        placeholder: string;
        connect: string;
        connecting: string;
        back: string;
        download: string;
        errors: Record<ServerError, string>;
    };
    welcome: {
        server: string;
        change: string;
    };
}

export const DESKTOP_TRANSLATIONS: Record<Language, DesktopTranslation> = {
    en: {
        setup: {
            hint: "Enter your server address",
            placeholder: "chat.example.org",
            connect: "Connect",
            connecting: "Connecting…",
            back: "Back",
            download: "Download the new version",
            errors: {
                invalid: "That doesn't look like a server address.",
                insecure: "Arcanum only connects over https://.",
                certificate: "This computer doesn't trust the server's certificate. Install the server's CA certificate (arcanum-ca.crt) here and try again.",
                unreachable: "Can't reach the server. Check the address and that the server is running.",
                "not-arcanum": "Something answers at this address, but it isn't an Arcanum server.",
                "app-outdated": "This server runs a newer Arcanum than this app supports. Update the app.",
                "server-outdated": "This server runs an older Arcanum than this app needs. Update the server (arcanum update).",
            },
        },
        welcome: {
            server: "Server",
            change: "Change",
        },
    },
    uk: {
        setup: {
            hint: "Введіть адресу сервера",
            placeholder: "chat.example.org",
            connect: "Підключитися",
            connecting: "Підключення…",
            back: "Назад",
            download: "Завантажити нову версію",
            errors: {
                invalid: "Це не схоже на адресу сервера.",
                insecure: "Arcanum підключається лише через https://.",
                certificate: "Цей комп'ютер не довіряє сертифікату сервера. Встановіть тут CA-сертифікат сервера (arcanum-ca.crt) і спробуйте ще раз.",
                unreachable: "Не вдається з'єднатися з сервером. Перевірте адресу і чи сервер запущений.",
                "not-arcanum": "За цією адресою щось відповідає, але це не сервер Arcanum.",
                "app-outdated": "Цей сервер працює на новішій версії Arcanum, ніж підтримує застосунок. Оновіть застосунок.",
                "server-outdated": "Цей сервер працює на старішій версії Arcanum, ніж потрібна застосунку. Оновіть сервер (arcanum update).",
            },
        },
        welcome: {
            server: "Сервер",
            change: "Змінити",
        },
    },
    de: {
        setup: {
            hint: "Gib die Adresse deines Servers ein",
            placeholder: "chat.example.org",
            connect: "Verbinden",
            connecting: "Verbinde…",
            back: "Zurück",
            download: "Neue Version herunterladen",
            errors: {
                invalid: "Das sieht nicht nach einer Serveradresse aus.",
                insecure: "Arcanum verbindet sich nur über https://.",
                certificate: "Dieser Computer vertraut dem Zertifikat des Servers nicht. Installiere hier das CA-Zertifikat des Servers (arcanum-ca.crt) und versuche es erneut.",
                unreachable: "Der Server ist nicht erreichbar. Prüfe die Adresse und ob der Server läuft.",
                "not-arcanum": "Unter dieser Adresse antwortet etwas, aber kein Arcanum-Server.",
                "app-outdated": "Dieser Server läuft mit einer neueren Arcanum-Version, als diese App unterstützt. Aktualisiere die App.",
                "server-outdated": "Dieser Server läuft mit einer älteren Arcanum-Version, als diese App braucht. Aktualisiere den Server (arcanum update).",
            },
        },
        welcome: {
            server: "Server",
            change: "Ändern",
        },
    },
};
