import { test } from "node:test"
import assert from "node:assert/strict"
import { pickScreen, roomHeight, screenAt, belowPoint } from "../shell/lib/screens.mjs"

test("pickScreen finds the named screen", () => {
    assert.equal(pickScreen(["DP-1", "DP-2"], "DP-2"), 1)
})

test("pickScreen falls back to the first screen for unknown names", () => {
    assert.equal(pickScreen(["DP-1", "DP-2"], "HDMI-A-9"), 0)
    assert.equal(pickScreen(["DP-1", "DP-2"], ""), 0)
})

test("pickScreen returns -1 when there are no screens", () => {
    assert.equal(pickScreen([], "DP-1"), -1)
    assert.equal(pickScreen(null, "DP-1"), -1)
})

test("roomHeight leaves out a horizontal bar and the edge margins", () => {
    assert.equal(roomHeight(640, { enabled: true, position: "top", floating: true }, 46, 10, 12), 640 - 56 - 24)
    assert.equal(roomHeight(640, { enabled: true, position: "bottom", floating: false }, 46, 10, 12), 640 - 46 - 24)
    assert.equal(roomHeight(640, { enabled: true, position: "right", floating: true }, 46, 10, 12), 640 - 24)
    assert.equal(roomHeight(640, { enabled: false, position: "top", floating: true }, 46, 10, 12), 640 - 24)
    assert.equal(roomHeight(0, null, 46, 10, 12), 0)
})

test("screenAt finds the screen under a global point and returns local coordinates", () => {
    const screens = [{ name: "A", x: 0, y: 690, width: 1920, height: 1080 }, { name: "B", x: 1920, y: 0, width: 2560, height: 1440 }]
    assert.deepEqual(screenAt(screens, 2000, 100), { index: 1, x: 80, y: 100 })
    assert.deepEqual(screenAt(screens, 10, 700), { index: 0, x: 10, y: 10 })
    assert.equal(screenAt(screens, 10, 10), null)
    assert.equal(screenAt(screens, "x", 10), null)
    assert.equal(screenAt([], 1, 1), null)
})

test("belowPoint centres a panel under the point and keeps it on screen", () => {
    assert.deepEqual(belowPoint({ x: 500, y: 300 }, 1920, 1080, 400, 200, 16, 12), { x: 300, y: 312 })
    assert.deepEqual(belowPoint({ x: 10, y: 300 }, 1920, 1080, 400, 200, 16, 12), { x: 16, y: 312 })
    assert.deepEqual(belowPoint({ x: 1910, y: 300 }, 1920, 1080, 400, 200, 16, 12), { x: 1504, y: 312 })
    assert.deepEqual(belowPoint({ x: 500, y: 1000 }, 1920, 1080, 400, 200, 16, 12), { x: 300, y: 788 })
    assert.deepEqual(belowPoint({ x: 500, y: 100 }, 1920, 300, 400, 280, 16, 12), { x: 300, y: 16 })
})
