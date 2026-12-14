import assert from "node:assert/strict";
import { test } from "node:test";
import { trayIconFile, trayLabels } from "./trayIcons.js";

test("unread count picks the badged icon", () => {
    assert.equal(trayIconFile(0), "tray.png");
    assert.equal(trayIconFile(-1), "tray.png");
    assert.equal(trayIconFile(Number.NaN), "tray.png");
    assert.equal(trayIconFile(1), "tray-1.png");
    assert.equal(trayIconFile(9), "tray-9.png");
    assert.equal(trayIconFile(10), "tray-9plus.png");
    assert.equal(trayIconFile(250), "tray-9plus.png");
});

test("tray menu follows the app's language, English otherwise", () => {
    assert.equal(trayLabels("uk").quit, "Вийти");
    assert.equal(trayLabels("de").open, "Arcanum öffnen");
    assert.equal(trayLabels("fr").quit, "Quit");
    assert.equal(trayLabels(undefined).quit, "Quit");
});
