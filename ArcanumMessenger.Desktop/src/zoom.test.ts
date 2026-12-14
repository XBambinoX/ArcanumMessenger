import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig, saveConfig } from "./config.js";
import { isZoomLevel, stepZoom, zoomKey } from "./zoom.js";

test("zoom steps through the stops and stops at the ends", () => {
    assert.equal(stepZoom(1, 1), 1.1);
    assert.equal(stepZoom(1.1, 1), 1.25);
    assert.equal(stepZoom(1, -1), 0.9);
    assert.equal(stepZoom(2, 1), 2);
    assert.equal(stepZoom(0.75, -1), 0.75);
    // Off the stops (a hand-edited config), it starts from the nearest one.
    assert.equal(stepZoom(1.3, 1), 1.5);
});

test("only the stops are zoom levels", () => {
    assert.ok(isZoomLevel(1.25));
    assert.ok(!isZoomLevel(1.3));
    assert.ok(!isZoomLevel("1.25"));
    assert.ok(!isZoomLevel(null));
});

test("Ctrl with + = - 0 zooms, nothing else does", () => {
    const key = (k: string, mods: { control?: boolean; alt?: boolean } = {}, type = "keyDown") =>
        zoomKey({ type, key: k, control: mods.control ?? true, alt: mods.alt ?? false });
    assert.equal(key("="), "in");
    assert.equal(key("+"), "in"); // German layout's own + key, and Ctrl+Shift+=
    assert.equal(key("-"), "out");
    assert.equal(key("0"), "reset");
    assert.equal(key("=", { control: false }), null);
    assert.equal(key("=", { alt: true }), null); // AltGr
    assert.equal(key("=", {}, "keyUp"), null);
    assert.equal(key("Insert"), null); // numpad 0 with Num Lock off
    assert.equal(key("a"), null);
});

test("the text size survives in config.json, a bad one doesn't", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "arcanum-config-"));
    try {
        const file = path.join(dir, "config.json");
        saveConfig(file, { server: "https://chat.example.org", zoom: 1.25 });
        assert.equal(loadConfig(file).zoom, 1.25);
        writeFileSync(file, JSON.stringify({ zoom: 7 }));
        assert.equal(loadConfig(file).zoom, undefined);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
