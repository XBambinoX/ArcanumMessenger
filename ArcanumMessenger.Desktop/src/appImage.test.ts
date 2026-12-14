import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { dataHome, desktopEntry, integrateAppImage, quoteExec } from "./appImage.js";

test("Exec quoting follows the Desktop Entry spec", () => {
    assert.equal(quoteExec("/home/me/Apps/arcanum.AppImage"), '"/home/me/Apps/arcanum.AppImage"');
    assert.equal(quoteExec("/home/me/My Apps/a.AppImage"), '"/home/me/My Apps/a.AppImage"');
    // $ -> \$ (Exec quoting) -> \\$ (string escaping)
    assert.equal(quoteExec("/tmp/$x/a"), '"/tmp/\\\\$x/a"');
    assert.equal(quoteExec('/tmp/"q"/a'), '"/tmp/\\\\"q\\\\"/a"');
    assert.equal(quoteExec("/tmp/100%/a"), '"/tmp/100%%/a"');
});

function setup() {
    const root = mkdtempSync(path.join(os.tmpdir(), "arcanum-appimage-"));
    const icon = path.join(root, "icon.png");
    writeFileSync(icon, "png");
    return { root, icon, data: path.join(root, "share") };
}

test("adds, keeps and updates its own menu entry", () => {
    const { icon, data } = setup();
    const entry = path.join(data, "applications", "arcanum-messenger.desktop");

    assert.equal(integrateAppImage("/opt/a/one.AppImage", icon, data), "added");
    assert.equal(readFileSync(entry, "utf8"), desktopEntry("/opt/a/one.AppImage"));
    assert.ok(existsSync(path.join(data, "icons", "hicolor", "512x512", "apps", "arcanum-messenger.png")));

    assert.equal(integrateAppImage("/opt/a/one.AppImage", icon, data), "unchanged");
    assert.equal(integrateAppImage("/opt/b/two.AppImage", icon, data), "updated");
    assert.match(readFileSync(entry, "utf8"), /^Exec="\/opt\/b\/two\.AppImage" %U$/m);
});

test("leaves an entry the user wrote alone", () => {
    const { icon, data } = setup();
    const entry = path.join(data, "applications", "arcanum-messenger.desktop");
    mkdirSync(path.dirname(entry), { recursive: true });
    writeFileSync(entry, "[Desktop Entry]\nName=Mine\n");

    assert.equal(integrateAppImage("/opt/a/one.AppImage", icon, data), "not-ours");
    assert.equal(readFileSync(entry, "utf8"), "[Desktop Entry]\nName=Mine\n");
});

test("XDG_DATA_HOME only when absolute", () => {
    assert.equal(dataHome({ XDG_DATA_HOME: "/x/share" }, "/home/me"), "/x/share");
    assert.equal(dataHome({ XDG_DATA_HOME: "rel/share" }, "/home/me"), "/home/me/.local/share");
    assert.equal(dataHome({}, "/home/me"), "/home/me/.local/share");
});
