import assert from "node:assert/strict";
import test from "node:test";
import { contextMenuItems, type ContextParams } from "./contextMenu.js";

const params = (p: Partial<ContextParams> = {}): ContextParams => ({
    isEditable: false,
    selectionText: "",
    linkURL: "",
    editFlags: { canCut: false, canCopy: false, canPaste: true, canSelectAll: true },
    ...p,
});
const labels = (items: ReturnType<typeof contextMenuItems>) =>
    items.map(i => (i === "separator" ? "-" : `${i.label}${i.enabled ? "" : " (off)"}`));

test("a text field gets cut, copy, paste and select all", () => {
    assert.deepEqual(labels(contextMenuItems(params({ isEditable: true }), "en")),
        ["Cut (off)", "Copy (off)", "Paste", "-", "Select All"]);
    assert.deepEqual(labels(contextMenuItems(params({
        isEditable: true, editFlags: { canCut: true, canCopy: true, canPaste: false, canSelectAll: true },
    }), "en")), ["Cut", "Copy", "Paste (off)", "-", "Select All"]);
});

test("selected text gets copy, a link gets copy link", () => {
    assert.deepEqual(labels(contextMenuItems(params({ selectionText: "hello" }), "en")), ["Copy"]);
    assert.deepEqual(labels(contextMenuItems(params({ linkURL: "https://example.org/" }), "en")), ["Copy Link"]);
    assert.deepEqual(labels(contextMenuItems(params({ selectionText: "hi", linkURL: "mailto:a@example.org" }), "en")),
        ["Copy", "-", "Copy Link"]);
});

test("nothing to offer, no menu", () => {
    assert.deepEqual(contextMenuItems(params(), "en"), []);
    assert.deepEqual(contextMenuItems(params({ selectionText: "  \n" }), "en"), []);
    assert.deepEqual(contextMenuItems(params({ linkURL: "javascript:alert(1)" }), "en"), []);
    assert.deepEqual(contextMenuItems(params({ linkURL: "blob:https://chat.example.org/x" }), "en"), []);
});

test("in the app's language, English when it's unknown", () => {
    assert.deepEqual(labels(contextMenuItems(params({ isEditable: true }), "uk")),
        ["Вирізати (off)", "Копіювати (off)", "Вставити", "-", "Виділити все"]);
    assert.deepEqual(labels(contextMenuItems(params({ linkURL: "https://example.org/" }), "de")), ["Link kopieren"]);
    assert.deepEqual(labels(contextMenuItems(params({ selectionText: "x" }), "fr")), ["Copy"]);
});
