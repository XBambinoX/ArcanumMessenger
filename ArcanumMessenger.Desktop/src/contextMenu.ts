// The right-click menu Electron doesn't have: a browser gives every text
// field Cut/Copy/Paste and every link Copy Link, an Electron window gives
// nothing. Where the messenger has a menu of its own (messages, media) it
// takes the click first and this one doesn't show.

export type ContextAction = "cut" | "copy" | "paste" | "selectAll" | "copyLink";
export type ContextItem = { action: ContextAction; label: string; enabled: boolean } | "separator";

// The parts of Electron's ContextMenuParams this needs.
export interface ContextParams {
    isEditable: boolean;
    selectionText: string;
    linkURL: string;
    editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll: boolean };
}

const LABELS: Record<string, Record<ContextAction, string>> = {
    en: { cut: "Cut", copy: "Copy", paste: "Paste", selectAll: "Select All", copyLink: "Copy Link" },
    uk: { cut: "Вирізати", copy: "Копіювати", paste: "Вставити", selectAll: "Виділити все", copyLink: "Копіювати посилання" },
    de: { cut: "Ausschneiden", copy: "Kopieren", paste: "Einfügen", selectAll: "Alles auswählen", copyLink: "Link kopieren" },
};

// Empty when there's nothing to offer - then no menu opens at all.
export function contextMenuItems(params: ContextParams, language: string | undefined): ContextItem[] {
    const labels = LABELS[language ?? ""] ?? LABELS.en;
    const item = (action: ContextAction, enabled = true): ContextItem => ({ action, label: labels[action], enabled });
    const items: ContextItem[] = [];

    if (params.isEditable) {
        const f = params.editFlags;
        items.push(item("cut", f.canCut), item("copy", f.canCopy), item("paste", f.canPaste), "separator",
            item("selectAll", f.canSelectAll));
    } else if (params.selectionText.trim() !== "") {
        items.push(item("copy"));
    }

    if (/^(https?|mailto):/i.test(params.linkURL)) {
        if (items.length > 0) items.push("separator");
        items.push(item("copyLink"));
    }
    return items;
}
