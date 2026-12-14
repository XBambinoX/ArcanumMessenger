import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SIZE, initialBounds, parseWindowState } from "./windowState.js";

test("a saved window state is read back, a broken one isn't", () => {
    assert.deepEqual(parseWindowState({ width: 1000, height: 700, maximized: true }),
        { width: 1000, height: 700, maximized: true });
    assert.deepEqual(parseWindowState({ width: 1000, height: 700, x: -20, y: 40 }),
        { width: 1000, height: 700, x: -20, y: 40, maximized: false });
    assert.deepEqual(parseWindowState({ width: 1000, height: 700, x: 10 }), { width: 1000, height: 700, maximized: false });
    assert.equal(parseWindowState({ width: 100, height: 700 }), undefined); // under the minimum
    assert.equal(parseWindowState({ width: 1000.5, height: 700 }), undefined);
    assert.equal(parseWindowState({ width: "1000", height: 700 }), undefined);
    assert.equal(parseWindowState(null), undefined);
});

const screen = { x: 0, y: 0, width: 1920, height: 1040 };
const right = { x: 1920, y: 0, width: 1280, height: 1024 };

test("first start: the default size, centred", () => {
    assert.deepEqual(initialBounds(undefined, [screen]), DEFAULT_SIZE);
});

test("the saved size and place come back", () => {
    assert.deepEqual(initialBounds({ width: 1000, height: 700, x: 100, y: 50, maximized: false }, [screen]),
        { x: 100, y: 50, width: 1000, height: 700 });
    // On the second screen, still there.
    assert.deepEqual(initialBounds({ width: 1000, height: 700, x: 2000, y: 50, maximized: false }, [screen, right]),
        { x: 2000, y: 50, width: 1000, height: 700 });
});

test("a place on a screen that's gone is dropped, the size kept", () => {
    assert.deepEqual(initialBounds({ width: 1000, height: 700, x: 2000, y: 50, maximized: false }, [screen]),
        { width: 1000, height: 700 });
    // Title bar above the top of the screen: can't be grabbed.
    assert.deepEqual(initialBounds({ width: 1000, height: 700, x: 100, y: -200, maximized: false }, [screen]),
        { width: 1000, height: 700 });
});

test("a size bigger than any screen now is shrunk to fit", () => {
    assert.deepEqual(initialBounds({ width: 3000, height: 2000, maximized: false }, [screen]), { width: 1920, height: 1040 });
});
