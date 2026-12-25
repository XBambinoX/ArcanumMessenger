import type { Language } from "./language";

export interface ProfilePanelTranslation {
    sectionTitles: {
        main: string;
        account: string;
        notifications: string;
        privacy: string;
        chats: string;
        language: string;
        blocked: string;
        devices: string;
    };
    logOut: string;
    copyIdTitle: string;
    closeProfileAria: string;
    removePhotoButton: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    bioLabel: string;
    bioPlaceholder: string;
    charactersLeft: (n: number) => string;
    phoneLabel: string;
    phonePlaceholder: string;
    emailLabel: string;
    dangerZone: string;
    deleteMyAccount: string;
    messageNotificationsHeading: string;
    enableNotifications: string;
    groupChatNotifications: string;
    soundHeading: string;
    soundBubble: string;
    soundChime: string;
    soundBell: string;
    enableTotp: string;
    presenceHeading: string;
    showLastSeen: string;
    showOnlineStatus: string;
    sendReadReceipts: string;
    whoCanSeePhoneHeading: string;
    whoCanSeeBioHeading: string;
    whoCanSeePhotoHeading: string;
    whoCanSeeEmailHeading: string;
    whoCanAddMeHeading: string;
    blockedUsersRowLabel: string;
    noBlockedUsers: string;
    // The device list: every signed-in device, and ending any of them.
    devicesRowLabel: string;
    thisDevice: string;
    otherDevices: string;
    activeNow: string;
    lastActive: (when: string) => string;
    unknownDevice: string;
    endSession: string;
    endOtherSessions: string;
    endOtherSessionsConfirm: string;
    endOtherSessionsConfirmButton: string;
    noOtherDevices: string;
    devicesHint: string;
    devicesLoadFailed: string;
    themeHeading: string;
    themeSystem: string;
    themeDark: string;
    themeLight: string;
    textSizeHeading: string;
    textSizeHint: string;
    micHeading: string;
    micDefaultOption: string;
    micPermissionHint: string;
    // Desktop: device names show without asking first, so an empty list
    // just means there's no microphone.
    micNoneDesktop: string;
    micMobileLimitationNote: string;
    everyoneOption: string;
    myContactsOption: string;
    nobodyOption: string;
}

export interface DeleteAccountModalTranslation {
    tooManyAttempts: string;
    incorrectPassword: string;
    somethingWrong: string;
    warningTitle: string;
    warningText: string;
    cancel: string;
    continueLabel: string;
    continueWithCountdown: (seconds: number) => string;
    confirmPasswordTitle: string;
    confirmPasswordText: string;
    passwordPlaceholder: string;
    deleting: string;
    deleteAccountButton: string;
}

export const DELETE_ACCOUNT_TRANSLATIONS: Record<Language, DeleteAccountModalTranslation> = {
    en: {
        tooManyAttempts: "Too many attempts. Try again later.",
        incorrectPassword: "Incorrect password",
        somethingWrong: "Something went wrong",
        warningTitle: "Delete Account",
        warningText:
            "This will permanently delete your account, messages, and all associated data. This action cannot be undone.",
        cancel: "Cancel",
        continueLabel: "Continue",
        continueWithCountdown: (s) => `Continue (${s})`,
        confirmPasswordTitle: "Confirm Your Password",
        confirmPasswordText: "Enter your password to permanently delete your account.",
        passwordPlaceholder: "Password",
        deleting: "Deleting...",
        deleteAccountButton: "Delete Account",
    },
    uk: {
        tooManyAttempts: "Занадто багато спроб. Спробуйте пізніше.",
        incorrectPassword: "Неправильний пароль",
        somethingWrong: "Щось пішло не так",
        warningTitle: "Видалення акаунту",
        warningText:
            "Це остаточно видалить ваш акаунт, повідомлення та всі пов'язані дані. Цю дію неможливо скасувати.",
        cancel: "Скасувати",
        continueLabel: "Продовжити",
        continueWithCountdown: (s) => `Продовжити (${s})`,
        confirmPasswordTitle: "Підтвердьте свій пароль",
        confirmPasswordText: "Введіть пароль, щоб остаточно видалити акаунт.",
        passwordPlaceholder: "Пароль",
        deleting: "Видалення...",
        deleteAccountButton: "Видалити акаунт",
    },
    de: {
        tooManyAttempts: "Zu viele Versuche. Versuche es später erneut.",
        incorrectPassword: "Falsches Passwort",
        somethingWrong: "Etwas ist schiefgelaufen",
        warningTitle: "Konto löschen",
        warningText:
            "Dadurch werden dein Konto, deine Nachrichten und alle zugehörigen Daten dauerhaft gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.",
        cancel: "Abbrechen",
        continueLabel: "Weiter",
        continueWithCountdown: (s) => `Weiter (${s})`,
        confirmPasswordTitle: "Passwort bestätigen",
        confirmPasswordText: "Gib dein Passwort ein, um dein Konto dauerhaft zu löschen.",
        passwordPlaceholder: "Passwort",
        deleting: "Wird gelöscht...",
        deleteAccountButton: "Konto löschen",
    },
};

export const PROFILE_PANEL_TRANSLATIONS: Record<Language, ProfilePanelTranslation> = {
    en: {
        sectionTitles: {
            main: "Profile",
            account: "My Account",
            notifications: "Notifications and Sounds",
            privacy: "Privacy and Security",
            chats: "Chat Settings",
            language: "Language",
            blocked: "Blocked Users",
            devices: "Devices",
        },
        logOut: "Log out",
        copyIdTitle: "Copy ID",
        closeProfileAria: "Close profile",
        removePhotoButton: "Remove photo",
        usernameLabel: "Username",
        usernamePlaceholder: "Your username",
        bioLabel: "Bio",
        bioPlaceholder: "Tell something about yourself",
        charactersLeft: (n) => `${n} characters left`,
        phoneLabel: "Phone number",
        phonePlaceholder: "+1...",
        emailLabel: "Email",
        dangerZone: "Danger Zone",
        deleteMyAccount: "Delete My Account",
        messageNotificationsHeading: "Message Notifications",
        enableNotifications: "Enable notifications",
        groupChatNotifications: "Group chat notifications",
        soundHeading: "Sound",
        soundBubble: "Bubble",
        soundChime: "Chime",
        soundBell: "Bell",
        enableTotp: "Enable TOTP",
        presenceHeading: "Presence",
        showLastSeen: "Show last seen",
        showOnlineStatus: "Show online status",
        sendReadReceipts: "Send read receipts",
        whoCanSeePhoneHeading: "Who can see my phone number",
        whoCanSeeBioHeading: "Who can see my bio",
        whoCanSeePhotoHeading: "Who can see my profile photo",
        whoCanSeeEmailHeading: "Who can see my email",
        whoCanAddMeHeading: "Who can add me to chats",
        blockedUsersRowLabel: "Blocked users",
        noBlockedUsers: "No blocked users.",
        devicesRowLabel: "Signed-in devices",
        thisDevice: "This device",
        otherDevices: "Other devices",
        activeNow: "Active now",
        lastActive: (when) => `Last active ${when}`,
        unknownDevice: "Unknown device",
        endSession: "End",
        endOtherSessions: "End all other sessions",
        endOtherSessionsConfirm: "Sign out every other device?",
        endOtherSessionsConfirmButton: "Sign them out",
        noOtherDevices: "No other device is signed in.",
        devicesHint: "An ended device is signed out right away if it's online, otherwise the next time it connects. Signing in there again takes the password.",
        devicesLoadFailed: "Couldn't load the devices.",
        themeHeading: "Theme",
        themeSystem: "System",
        themeDark: "Dark",
        themeLight: "Light",
        textSizeHeading: "Text size",
        textSizeHint: "Also Ctrl + and Ctrl − or Ctrl + mouse wheel; Ctrl 0 goes back to 100%.",
        micHeading: "Microphone",
        micDefaultOption: "System default",
        micPermissionHint: "Send a voice message once to see your microphones here",
        micNoneDesktop: "No microphone found",
        micMobileLimitationNote: "On most phone browsers only one generic microphone entry is available here, not each physical device - this only really lets you pick between devices on desktop.",
        everyoneOption: "Everyone",
        myContactsOption: "My Contacts",
        nobodyOption: "Nobody",
    },
    uk: {
        sectionTitles: {
            main: "Профіль",
            account: "Мій акаунт",
            notifications: "Сповіщення та звуки",
            privacy: "Приватність і безпека",
            chats: "Налаштування чату",
            language: "Мова",
            blocked: "Заблоковані користувачі",
            devices: "Пристрої",
        },
        logOut: "Вийти",
        copyIdTitle: "Скопіювати ID",
        closeProfileAria: "Закрити профіль",
        removePhotoButton: "Видалити фото",
        usernameLabel: "Ім'я користувача",
        usernamePlaceholder: "Ваше ім'я користувача",
        bioLabel: "Про себе",
        bioPlaceholder: "Розкажіть трохи про себе",
        charactersLeft: (n) => `Залишилось символів: ${n}`,
        phoneLabel: "Номер телефону",
        phonePlaceholder: "+1...",
        emailLabel: "Електронна пошта",
        dangerZone: "Небезпечна зона",
        deleteMyAccount: "Видалити мій акаунт",
        messageNotificationsHeading: "Сповіщення про повідомлення",
        enableNotifications: "Увімкнути сповіщення",
        groupChatNotifications: "Сповіщення групових чатів",
        soundHeading: "Звук",
        soundBubble: "Бульбашка",
        soundChime: "Дзвіночок",
        soundBell: "Дзвінок",
        enableTotp: "Увімкнути TOTP",
        presenceHeading: "Присутність",
        showLastSeen: "Показувати час останнього візиту",
        showOnlineStatus: "Показувати статус онлайн",
        sendReadReceipts: "Надсилати підтвердження прочитання",
        whoCanSeePhoneHeading: "Хто бачить мій номер телефону",
        whoCanSeeBioHeading: "Хто бачить мій опис",
        whoCanSeePhotoHeading: "Хто бачить моє фото профілю",
        whoCanSeeEmailHeading: "Хто бачить мою електронну пошту",
        whoCanAddMeHeading: "Хто може додавати мене до чатів",
        blockedUsersRowLabel: "Заблоковані користувачі",
        noBlockedUsers: "Немає заблокованих користувачів.",
        devicesRowLabel: "Пристрої з входом",
        thisDevice: "Цей пристрій",
        otherDevices: "Інші пристрої",
        activeNow: "Активний зараз",
        lastActive: (when) => `Остання активність: ${when}`,
        unknownDevice: "Невідомий пристрій",
        endSession: "Завершити",
        endOtherSessions: "Завершити всі інші сеанси",
        endOtherSessionsConfirm: "Вийти з акаунту на всіх інших пристроях?",
        endOtherSessionsConfirmButton: "Вийти на них",
        noOtherDevices: "Інших пристроїв з входом немає.",
        devicesHint: "Завершений пристрій виходить з акаунту одразу, якщо він у мережі, інакше під час наступного підключення. Щоб увійти на ньому знову, знадобиться пароль.",
        devicesLoadFailed: "Не вдалося завантажити пристрої.",
        themeHeading: "Тема",
        themeSystem: "Системна",
        themeDark: "Темна",
        themeLight: "Світла",
        textSizeHeading: "Розмір тексту",
        textSizeHint: "Також Ctrl + і Ctrl − або Ctrl + колесо миші; Ctrl 0 повертає 100%.",
        micHeading: "Мікрофон",
        micDefaultOption: "Системний за замовчуванням",
        micPermissionHint: "Надішліть голосове повідомлення хоча б раз, щоб побачити тут ваші мікрофони",
        micNoneDesktop: "Мікрофон не знайдено",
        micMobileLimitationNote: "У більшості мобільних браузерів тут доступний лише один загальний пункт мікрофона, а не кожен фізичний пристрій окремо - реальний вибір між пристроями працює тільки на комп'ютері.",
        everyoneOption: "Усі",
        myContactsOption: "Мої контакти",
        nobodyOption: "Ніхто",
    },
    de: {
        sectionTitles: {
            main: "Profil",
            account: "Mein Konto",
            notifications: "Benachrichtigungen und Sounds",
            privacy: "Datenschutz und Sicherheit",
            chats: "Chat-Einstellungen",
            language: "Sprache",
            blocked: "Blockierte Nutzer",
            devices: "Geräte",
        },
        logOut: "Abmelden",
        copyIdTitle: "ID kopieren",
        closeProfileAria: "Profil schließen",
        removePhotoButton: "Foto entfernen",
        usernameLabel: "Benutzername",
        usernamePlaceholder: "Dein Benutzername",
        bioLabel: "Bio",
        bioPlaceholder: "Erzähl etwas über dich",
        charactersLeft: (n) => `Noch ${n} Zeichen`,
        phoneLabel: "Telefonnummer",
        phonePlaceholder: "+1...",
        emailLabel: "E-Mail",
        dangerZone: "Gefahrenzone",
        deleteMyAccount: "Mein Konto löschen",
        messageNotificationsHeading: "Nachrichtenbenachrichtigungen",
        enableNotifications: "Benachrichtigungen aktivieren",
        groupChatNotifications: "Gruppenchat-Benachrichtigungen",
        soundHeading: "Sound",
        soundBubble: "Blase",
        soundChime: "Glockenspiel",
        soundBell: "Glocke",
        enableTotp: "TOTP aktivieren",
        presenceHeading: "Präsenz",
        showLastSeen: "Zuletzt online anzeigen",
        showOnlineStatus: "Online-Status anzeigen",
        sendReadReceipts: "Lesebestätigungen senden",
        whoCanSeePhoneHeading: "Wer meine Telefonnummer sehen kann",
        whoCanSeeBioHeading: "Wer meine Bio sehen kann",
        whoCanSeePhotoHeading: "Wer mein Profilfoto sehen kann",
        whoCanSeeEmailHeading: "Wer meine E-Mail sehen kann",
        whoCanAddMeHeading: "Wer mich zu Chats hinzufügen kann",
        blockedUsersRowLabel: "Blockierte Nutzer",
        noBlockedUsers: "Keine blockierten Nutzer.",
        devicesRowLabel: "Angemeldete Geräte",
        thisDevice: "Dieses Gerät",
        otherDevices: "Andere Geräte",
        activeNow: "Gerade aktiv",
        lastActive: (when) => `Zuletzt aktiv ${when}`,
        unknownDevice: "Unbekanntes Gerät",
        endSession: "Beenden",
        endOtherSessions: "Alle anderen Sitzungen beenden",
        endOtherSessionsConfirm: "Alle anderen Geräte abmelden?",
        endOtherSessionsConfirmButton: "Abmelden",
        noOtherDevices: "Kein anderes Gerät ist angemeldet.",
        devicesHint: "Ein beendetes Gerät wird sofort abgemeldet, wenn es online ist, sonst bei der nächsten Verbindung. Für eine neue Anmeldung dort braucht es das Passwort.",
        devicesLoadFailed: "Die Geräte konnten nicht geladen werden.",
        themeHeading: "Design",
        themeSystem: "System",
        themeDark: "Dunkel",
        themeLight: "Hell",
        textSizeHeading: "Textgröße",
        textSizeHint: "Auch mit Strg + und Strg − oder Strg + Mausrad; Strg 0 stellt 100 % wieder her.",
        micHeading: "Mikrofon",
        micDefaultOption: "Systemstandard",
        micPermissionHint: "Sende einmal eine Sprachnachricht, um deine Mikrofone hier zu sehen",
        micNoneDesktop: "Kein Mikrofon gefunden",
        micMobileLimitationNote: "Auf den meisten Handy-Browsern gibt es hier nur einen allgemeinen Mikrofon-Eintrag statt jedes einzelnen Geräts - eine echte Auswahl zwischen Geräten funktioniert nur am Desktop.",
        everyoneOption: "Alle",
        myContactsOption: "Meine Kontakte",
        nobodyOption: "Niemand",
    },
};
