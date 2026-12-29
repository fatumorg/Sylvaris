import { test } from "node:test"
import assert from "node:assert/strict"
import { TYPES, DEFAULT_WIDGETS, validateWidgets, place, nudge, newId, tooMany, servicesFor, span, cpuDelta, memUsed, netRate, daysUntil, validateOptions, rateText, usedOf } from "../shell/lib/widgets.mjs"

const ON = { enabled: { diver: true, temp: true } }

test("an item whose screen is gone stays in settings but has no place", () => {
    const v = validateWidgets({ items: [{ id: "abcd", type: "clock", screen: "HDMI-A-9" }] }, {}).values
    assert.equal(v.items.length, 1)
    assert.equal(place(v.items[0], [{ name: "DP-1", width: 1920, height: 1080 }], 80, 12), null)
    assert.notEqual(place(v.items[0], [{ name: "HDMI-A-9", width: 1920, height: 1080 }], 80, 12), null)
})

test("hand edited junk drops with one error each and the rest loads", () => {
    const r = validateWidgets({
        items: [
            { type: "toaster" },
            { id: "aaaa", type: "clock", w: -3, h: 999 },
            { id: "aaaa", type: "weather" },
            "nope",
            { type: "photos", anchor: "middle", layer: "sky", options: { mode: "hologram", interval: -5 } }
        ]
    }, {})
    assert.equal(r.values.items.length, 3)
    assert.equal(r.errors.length, 3)
    const [clock, weather, photos] = r.values.items
    assert.equal(clock.id, "aaaa")
    assert.notEqual(weather.id, "aaaa")
    assert.match(weather.id, /^[a-z0-9]{4}$/)
    assert.deepEqual([clock.w, clock.h], [TYPES.clock.sizes.min[0], TYPES.clock.sizes.max[1]])
    assert.equal(photos.anchor, "top-left")
    assert.equal(photos.layer, "desktop")
    assert.equal(photos.options.mode, "single")
    assert.equal(photos.options.interval, 3)
})

test("defaults are valid as they are", () => {
    assert.deepEqual(validateWidgets(DEFAULT_WIDGETS, {}).values, DEFAULT_WIDGETS)
    assert.deepEqual(validateWidgets(undefined, {}).values, DEFAULT_WIDGETS)
})

test("place keeps a far widget on a small screen", () => {
    const r = place({ screen: "eDP-1", anchor: "top-left", col: 40, row: 0, w: 4, h: 2 }, [{ name: "eDP-1", width: 1366, height: 768 }], 80, 12)
    assert.equal(r.w, span(4, 80, 12))
    assert.equal(r.x, 1366 - r.w)
    assert.equal(r.y, 12)
})

test("anchors count from their own corner", () => {
    const s = [{ name: "a", width: 1000, height: 800 }]
    const r = place({ screen: "a", anchor: "bottom-right", col: 0, row: 0, w: 2, h: 2 }, s, 80, 12)
    assert.deepEqual(r, { x: 1000 - 12 - 172, y: 800 - 12 - 172, w: 172, h: 172 })
    const c = place({ screen: "a", anchor: "center", col: 0, row: 0, w: 2, h: 2 }, s, 80, 12)
    assert.deepEqual([c.x, c.y], [414, 314])
})

test("nudge moves the second of two stacked items down by whole cells", () => {
    const s = { name: "a", width: 1920, height: 1080 }
    const items = [
        { id: "aaaa", screen: "a", anchor: "top-left", col: 0, row: 0, w: 2, h: 2 },
        { id: "bbbb", screen: "a", anchor: "top-left", col: 0, row: 0, w: 2, h: 2 },
        { id: "cccc", screen: "b", anchor: "top-left", col: 0, row: 0, w: 2, h: 2 }
    ]
    const out = nudge(items, s, 80, 12)
    assert.equal(out[0].row, 0)
    assert.equal(out[1].row, 2)
    assert.equal(out[2], items[2])
})

test("nudge counts items without a screen as on the first screen", () => {
    const s = { name: "a", width: 1920, height: 1080 }
    const items = [
        { id: "aaaa", screen: "", anchor: "top-left", col: 0, row: 0, w: 2, h: 2 },
        { id: "bbbb", screen: "a", anchor: "top-left", col: 0, row: 0, w: 2, h: 2 }
    ]
    assert.equal(nudge(items, s, 80, 12, "a")[1].row, 2)
    assert.equal(nudge(items, s, 80, 12, "b")[1].row, 0)
})

test("nudge moves to the next column once a column is full instead of piling up", () => {
    const s = { name: "a", width: 1920, height: 1080 }
    const items = Array.from({ length: 10 }, (_, i) => ({ id: "w00" + i.toString(36), screen: "a", anchor: "top-left", col: 0, row: 0, w: 4, h: 4 }))
    const rects = nudge(items, s, 80, 12).map(i => place(i, [s], 80, 12))
    for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i], b = rects[j]
            assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), "items " + i + " and " + j + " overlap")
        }
})

test("nudge leaves an item where it asked to be when the screen is full", () => {
    const s = { name: "a", width: 1920, height: 1080 }
    const items = Array.from({ length: 11 }, (_, i) => ({ id: "w00" + i.toString(36), screen: "a", anchor: "top-left", col: 0, row: 0, w: 4, h: 4 }))
    const last = nudge(items, s, 80, 12)[10]
    assert.deepEqual([last.col, last.row], [0, 0])
})

test("plugin widgets validate but sleep while their plugin is off", () => {
    const raw = { items: [{ type: "diver" }, { type: "temp" }, { type: "clock" }] }
    assert.deepEqual(validateWidgets(raw, {}).values.items.map(i => i.inactive), [true, true, false])
    assert.deepEqual(validateWidgets(raw, ON).values.items.map(i => i.inactive), [false, false, false])
})

test("widgets bring only the services their items need", () => {
    assert.deepEqual(servicesFor({ items: [{ type: "weather" }] }, {}), ["Weather", "Sky"])
    assert.deepEqual(servicesFor({ items: [] }, {}), [])
    assert.deepEqual(servicesFor({ items: [{ type: "temp" }] }, {}), [])
    assert.deepEqual(servicesFor({ items: [{ type: "stack", children: [{ type: "temp" }] }] }, ON), ["Temps"])
})

test("stacks hold widgets but not other stacks", () => {
    const r = validateWidgets({ items: [{ type: "stack", children: [{ type: "clock" }, { type: "stack" }] }] }, {})
    assert.equal(r.values.items[0].children.length, 1)
    assert.equal(r.errors.length, 1)
})

test("items without an id get the same id every time they load", () => {
    const raw = { items: [{ type: "clock" }, { id: "w000", type: "weather" }, { type: "photos" }] }
    const ids = validateWidgets(raw, {}).values.items.map(i => i.id)
    assert.deepEqual(validateWidgets(raw, {}).values.items.map(i => i.id), ids)
    assert.equal(new Set(ids).size, 3)
    assert.equal(ids[1], "w000")
})

test("newId is short and fresh", () => {
    const taken = []
    for (let i = 0; i < 200; i++)
        taken.push(newId(taken))
    assert.equal(new Set(taken).size, 200)
    assert.ok(taken.every(id => /^[a-z0-9]{4}$/.test(id)))
})

test("tooMany caps the widget count", () => {
    assert.equal(tooMany(new Array(25).fill({})), true)
    assert.equal(tooMany(new Array(24).fill({})), false)
})

import { zoneTime, snap, guides, resizeTo, begin, apply, undo, commit, wordClock, stackIndex, kittyOk, kittyArgs, moveArgs, shouldRestart, splitCommand, cavaConfig, parseBars, batteryRings, photoList, nextPhoto } from "../shell/lib/widgets.mjs"

test("snap rounds pixels to whole cells", () => {
    assert.equal(snap(170, 80, 12), 2)
    assert.equal(snap(-50, 80, 12), 0)
})

test("guides find a shared left edge", () => {
    const g = guides({ x: 102, y: 300, w: 100, h: 100 }, [{ x: 100, y: 0, w: 300, h: 50 }])
    assert.ok(g.some(x => x.axis === "x" && x.at === 100))
    assert.equal(guides({ x: 500, y: 500, w: 10, h: 10 }, [{ x: 0, y: 0, w: 10, h: 10 }]).length, 0)
})

test("resizeTo stays inside the type's sizes", () => {
    const r = resizeTo({ type: "clock", w: 4, h: 2 }, 99, 0)
    assert.deepEqual([r.w, r.h], [TYPES.clock.sizes.max[0], TYPES.clock.sizes.min[1]])
})

test("an edit session undoes a move and commits nudged", () => {
    const items = [
        { id: "aaaa", type: "clock", screen: "a", anchor: "top-left", col: 0, row: 0, w: 2, h: 2 },
        { id: "bbbb", type: "clock", screen: "a", anchor: "top-left", col: 4, row: 0, w: 2, h: 2 }
    ]
    let s = apply(begin(items), { kind: "move", id: "bbbb", dc: -4 })
    assert.equal(s.items[1].col, 0)
    assert.equal(undo(s).items[1].col, 4)
    const out = commit(s, [{ name: "a", width: 1920, height: 1080 }], 80, 12)
    assert.equal(out[1].row, 2)
    s = apply(s, { kind: "remove", id: "aaaa" })
    assert.equal(s.items.length, 1)
    assert.equal(undo(begin(items)).items, items)
})

test("moving right goes right whichever corner the item hangs from", () => {
    const item = { id: "aaaa", type: "clock", screen: "a", anchor: "top-right", col: 2, row: 1, w: 2, h: 2 }
    const screen = [{ name: "a", width: 1920, height: 1080 }]
    const before = place(item, screen, 80, 12)
    const after = place(apply(begin([item]), { kind: "move", id: "aaaa", dc: 1, dr: 1 }).items[0], screen, 80, 12)
    assert.equal(after.x - before.x, 92)
    assert.equal(after.y - before.y, 92)
})

test("the word clock lights the right words", () => {
    const w = wordClock(10, 30)
    assert.ok(w.includes("HALF") && w.includes("TEN"))
    assert.deepEqual(wordClock(10, 45).slice(-2), ["TO", "ELEVEN"])
    assert.deepEqual(wordClock(0, 0), ["IT", "IS", "TWELVE", "OCLOCK"])
    assert.deepEqual(wordClock(3, 59).slice(-2), ["FOUR", "OCLOCK"])
})

test("stacks turn around both ends", () => {
    assert.equal(stackIndex(0, 3, -1), 2)
    assert.equal(stackIndex(2, 3, 1), 0)
    assert.equal(stackIndex(0, 0, 1), 0)
})

test("kitty 0.42 or newer runs the terminal widget", () => {
    assert.equal(kittyOk("kitty 0.41.9 created by Kovid Goyal"), false)
    assert.equal(kittyOk("kitty 0.42.0 created by Kovid Goyal"), true)
    assert.equal(kittyOk("kitty 1.0.0"), true)
    assert.equal(kittyOk(""), false)
})

test("kitty gets the command as argv, never through a shell", () => {
    const item = { id: "k3f9", layer: "desktop", options: Object.assign({}, TYPES.terminal.defaults, { command: "cava" }) }
    const rect = { x: 10, y: 20, w: 400, h: 200 }
    const a = kittyArgs(item, rect, "DP-1", "/run/s.sock")
    assert.deepEqual(a.slice(-1), ["cava"])
    assert.ok(a.includes("--edge=none"))
    assert.equal(a[a.indexOf("--layer") + 1], "bottom")
    assert.equal(a[a.indexOf("--focus-policy") + 1], "not-allowed")
    const shell = kittyArgs(Object.assign({}, item, { options: TYPES.terminal.defaults }), rect, "DP-1", "/run/s.sock")
    assert.equal(shell[shell.length - 1], "window_border_width=0")
    assert.equal(shell[shell.indexOf("--focus-policy") + 1], "on-demand")
    assert.deepEqual(splitCommand("btop --utf-force 'a b' \"\""), ["btop", "--utf-force", "a b", ""])
    assert.ok(moveArgs(rect, "/run/s.sock", 10).includes("--action=os-panel"))
})

test("the kitty panel fills the widget minus its padding, whatever kitty.conf adds", () => {
    const item = { id: "k3f9", layer: "desktop", options: Object.assign({}, TYPES.terminal.defaults, { padding: 10 }) }
    const rect = { x: 10, y: 20, w: 400, h: 200 }
    const a = kittyArgs(item, rect, "DP-1", "/run/s.sock")
    const at = flag => a[a.indexOf(flag) + 1]
    assert.deepEqual([at("--margin-left"), at("--margin-top"), at("--columns"), at("--lines")], ["20", "30", "380px", "180px"])
    for (const o of ["window_padding_width=0", "window_margin_width=0", "single_window_margin_width=0", "window_border_width=0"])
        assert.ok(a.includes(o), o)
    assert.deepEqual(moveArgs(rect, "/run/s.sock", 10).slice(-4), ["margin-left=20", "margin-top=30", "columns=380px", "lines=180px"])
    assert.deepEqual(moveArgs(rect, "/run/s.sock", 0).slice(-2), ["columns=400px", "lines=200px"])
})

test("a terminal that keeps dying stops after three quick exits", () => {
    assert.equal(shouldRestart([1000], 2000), true)
    assert.equal(shouldRestart([1000, 2000], 3000), true)
    assert.equal(shouldRestart([1000, 2000, 3000], 4000), false)
    assert.equal(shouldRestart([1000, 2000, 3000], 30000), true)
})

test("cava speaks raw ascii bars", () => {
    assert.match(cavaConfig({ bars: 3, fps: 60, smoothing: 0.5 }), /method = raw/)
    assert.doesNotMatch(cavaConfig({ bars: 3, fps: 60, smoothing: 0.5 }), /\[input\]/)
    assert.match(cavaConfig({ bars: 3, fps: 60, smoothing: 0.5, source: "bluez_output.74_3F_8E_90_8E_4B.1" }), /\[input\]\nmethod = pipewire\nsource = bluez_output\.74_3F_8E_90_8E_4B\.1\.monitor\n/)
    assert.doesNotMatch(cavaConfig({ bars: 3, fps: 60, smoothing: 0.5, source: "x\n[output]" }), /\[input\]/)
    assert.deepEqual(parseBars("0;500;1000;", 3), [0, 0.5, 1])
    assert.equal(parseBars("0;500;", 3), null)
    assert.equal(parseBars("x;y;z;", 3), null)
})

test("batteries split airpods into left, right and case", () => {
    const demo = [
        { name: "AirPods · Left", level: 82, charging: false, kind: "earbud", part: "left" },
        { name: "AirPods · Right", level: 78, charging: false, kind: "earbud", part: "right" },
        { name: "AirPods · Case", level: 55, charging: true, kind: "case", part: "case" },
        { name: "This computer", level: 40, kind: "battery" }
    ]
    const r = batteryRings(demo, {})
    assert.deepEqual(r.slice(0, 3).map(x => x.kind), ["bud-left", "bud-right", "case"])
    assert.equal(r[3].kind, "laptop")
    assert.deepEqual(batteryRings([], { hideEmpty: true }), [])
})

test("photoList keeps pictures only and caps the list", () => {
    assert.deepEqual(photoList("b.png\nnotes.txt\na.jpg\n"), ["a.jpg", "b.png"])
    assert.equal(photoList(Array.from({ length: 600 }, (_, i) => i + ".png").join("\n")).length, 500)
})

test("nextPhoto never repeats the same photo", () => {
    for (let i = 0; i < 5; i++)
        assert.notEqual(nextPhoto(i, 5, true, 7), i)
    assert.equal(nextPhoto(4, 5, false, 0), 0)
    assert.equal(nextPhoto(0, 1, true, 0), 0)
})

test("zoneTime reads a label and a UTC offset and rejects the rest", () => {
    const utc = new Date(Date.UTC(2026, 9, 28, 22, 15))
    const z = zoneTime(utc, "Tokyo +9", true)
    assert.equal(z.label, "Tokyo")
    assert.equal(z.time, "07:15")
    assert.equal(zoneTime(utc, "Mumbai +5:30", true).time, "03:45")
    assert.equal(zoneTime(utc, "-5", false).time, "5:15")
    assert.equal(zoneTime(utc, "-5", false).label, "UTC-5")
    assert.equal(zoneTime(utc, "Europe/Paris", true), null)
    assert.equal(zoneTime(utc, "Mars +30", true), null)
})

test("cpuDelta is the busy share between two /proc/stat samples", () => {
    const a = "cpu  100 0 100 700 100 0 0 0 0 0\ncpu0 1 2 3 4"
    const b = "cpu  150 0 150 800 100 0 0 0 0 0\ncpu0 1 2 3 4"
    assert.equal(cpuDelta(a, b), 0.5)
    assert.equal(cpuDelta(a, a), 0)
    assert.equal(cpuDelta("", b), 0)
})

test("memUsed counts what is not available", () => {
    assert.deepEqual(memUsed("MemTotal:       16000 kB\nMemFree:  1000 kB\nMemAvailable:    6000 kB\n"), { used: 10000 * 1024, total: 16000 * 1024 })
    assert.deepEqual(memUsed("nonsense"), { used: 0, total: 0 })
})

test("netRate sums every interface but loopback per second", () => {
    const head = "Inter-|   Receive |  Transmit\n face |bytes    packets errs drop fifo frame compressed multicast|bytes packets\n"
    const a = head + "    lo: 5000 0 0 0 0 0 0 0 5000 0 0 0 0 0 0 0\n  eth0: 1000 0 0 0 0 0 0 0 2000 0 0 0 0 0 0 0\n wlan0: 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n"
    const b = head + "    lo: 9000 0 0 0 0 0 0 0 9000 0 0 0 0 0 0 0\n  eth0: 3000 0 0 0 0 0 0 0 2500 0 0 0 0 0 0 0\n wlan0: 1000 0 0 0 0 0 0 0 500 0 0 0 0 0 0 0\n"
    assert.deepEqual(netRate(a, b, 2000), { rx: 1500, tx: 500 })
    assert.deepEqual(netRate(a, b, 0), { rx: 0, tx: 0 })
    assert.deepEqual(netRate(b, a, 1000), { rx: 0, tx: 0 })
})

test("daysUntil counts calendar days in local time", () => {
    const now = new Date(2026, 9, 28, 23, 30).getTime()
    assert.equal(daysUntil("2026-10-29", now), 1)
    assert.equal(daysUntil("2026-10-28", now), 0)
    assert.equal(daysUntil("2026-10-20", now), -8)
    assert.equal(daysUntil("2027-10-28", now), 365)
    assert.equal(daysUntil("soon", now), null)
    assert.equal(daysUntil("2026-02-31", now), null)
    assert.equal(daysUntil("2026-13-01", now), null)
})

test("a note keeps at most 20 000 characters", () => {
    assert.equal(validateOptions("note", { text: "x".repeat(25000) }).text.length, 20000)
})

test("system widget numbers stay short", () => {
    assert.equal(rateText(0), "0 B/s")
    assert.equal(rateText(780), "780 B/s")
    assert.equal(rateText(1234), "1.2 kB/s")
    assert.equal(rateText(56789000), "57 MB/s")
    assert.equal(usedOf(4.6e9, 33.4e9), "4.6/33 GB")
    assert.equal(usedOf(103e9, 386e9), "103/386 GB")
    assert.equal(usedOf(900e9, 1.2e12), "0.9/1.2 TB")
})

test("a set reaches a widget inside a stack", () => {
    const items = [{ id: "sa01", type: "stack", children: [{ id: "no01", type: "note", options: { text: "" } }, { id: "c001", type: "clock", options: {} }] }]
    const out = apply(begin(items), { kind: "set", id: "no01", values: { options: { text: "milk" } } }).items
    assert.equal(out[0].children[0].options.text, "milk")
    assert.equal(out[0].children[1], items[0].children[1])
    assert.equal(apply(begin(items), { kind: "set", id: "zzzz", values: { options: {} } }).items[0], items[0])
})

import { ANCHORS, zoneAt, offsetsFrom, dropAt } from "../shell/lib/widgets.mjs"

test("there are nine anchors, one per screen zone", () => {
    assert.deepEqual(ANCHORS, ["top-left", "top-center", "top-right", "center-left", "center", "center-right", "bottom-left", "bottom-center", "bottom-right"])
})

test("the edge-centre anchors centre along their edge", () => {
    const s = { name: "a", width: 1920, height: 1080 }
    const at = anchor => place({ screen: "a", anchor: anchor, col: 0, row: 0, w: 4, h: 2 }, [s], 80, 12)
    assert.deepEqual(at("top-center"), { x: 782, y: 12, w: 356, h: 172 })
    assert.deepEqual(at("bottom-center"), { x: 782, y: 896, w: 356, h: 172 })
    assert.deepEqual(at("center-left"), { x: 12, y: 454, w: 356, h: 172 })
    assert.deepEqual(at("center-right"), { x: 1552, y: 454, w: 356, h: 172 })
})

test("zoneAt splits the screen in thirds", () => {
    const s = { width: 1920, height: 1080 }
    assert.equal(zoneAt(10, 10, s), "top-left")
    assert.equal(zoneAt(960, 540, s), "center")
    assert.equal(zoneAt(1900, 540, s), "center-right")
    assert.equal(zoneAt(960, 1070, s), "bottom-center")
})

test("offsetsFrom puts a dropped rect back where it was for every anchor and resolution", () => {
    for (const s of [{ name: "a", width: 1920, height: 1080 }, { name: "a", width: 3840, height: 2160 }]) {
        for (const anchor of ANCHORS) {
            const item = { screen: "a", anchor: anchor, col: 2, row: 1, w: 4, h: 2 }
            const rect = place(item, [s], 80, 12)
            const back = offsetsFrom(rect, anchor, s, 80, 12)
            assert.deepEqual(place(Object.assign({}, item, back), [s], 80, 12), rect, anchor + " at " + s.width)
        }
    }
})

test("a widget dropped near the middle snaps exactly to the centre", () => {
    const s = { name: "a", width: 1920, height: 1080 }
    const rect = { x: (1920 - 356) / 2 + 20, y: (1080 - 172) / 2 - 30, w: 356, h: 172 }
    assert.deepEqual(offsetsFrom(rect, "center", s, 80, 12), { col: 0, row: 0 })
})

test("moving right goes right for the centre anchors too", () => {
    const s = begin([{ id: "aaaa", anchor: "top-center", col: 0, row: 0, w: 2, h: 2 }, { id: "bbbb", anchor: "center-right", col: 0, row: 0, w: 2, h: 2 }])
    const a = apply(apply(s, { kind: "move", id: "aaaa", dc: 1, dr: 1 }), { kind: "move", id: "bbbb", dc: 1, dr: 1 })
    assert.deepEqual([a.items[0].col, a.items[0].row], [1, 1])
    assert.deepEqual([a.items[1].col, a.items[1].row], [-1, 1])
})

test("old five-anchor configs still load unchanged", () => {
    const v = validateWidgets({ items: [{ id: "aaaa", type: "clock", anchor: "center" }, { id: "bbbb", type: "clock", anchor: "bottom-right" }, { id: "cccc", type: "clock", anchor: "middle" }] }, {}).values.items
    assert.deepEqual(v.map(i => i.anchor), ["center", "bottom-right", "top-left"])
})

import { validateStyle as styleOf, DEFAULT_STYLE as baseStyle } from "../shell/lib/widgets.mjs"

test("style has zoom, padding and idle opacity with safe defaults", () => {
    assert.equal(baseStyle.zoom, 1)
    assert.equal(baseStyle.padding, 1)
    assert.equal(baseStyle.idle, 1)
    assert.deepEqual(styleOf({}, false).zoom, 1)
})

test("zoom, padding and idle opacity are clamped and dropped when junk", () => {
    assert.deepEqual(styleOf({ zoom: 9, padding: -1, idle: 0 }, true), { zoom: 1.6, padding: 0, idle: 0.15 })
    assert.deepEqual(styleOf({ zoom: "big", padding: null, idle: NaN }, true), {})
})

test("weather can cap its forecast and hide the condition, calendar can hide its title", () => {
    assert.deepEqual([validateOptions("weather", {}).forecast, validateOptions("weather", {}).condition], [7, true])
    assert.equal(validateOptions("weather", { forecast: 99 }).forecast, 7)
    assert.equal(validateOptions("weather", { forecast: 0 }).forecast, 0)
    assert.equal(validateOptions("calendar", {}).title, true)
    assert.equal(validateOptions("calendar", { title: false }).title, false)
})

test("dropAt centres a new widget on the point it was dropped at", () => {
    const s = { name: "A", width: 1920, height: 1080 }
    const at = (x, y) => {
        const spot = dropAt("clock", s, x, y, 64, 12)
        const r = place(Object.assign({ screen: "A", w: 4, h: 2 }, spot), [s], 64, 12)
        return { anchor: spot.anchor, cx: r.x + r.w / 2, cy: r.y + r.h / 2 }
    }
    assert.deepEqual(dropAt("clock", s, 960, 540, 64, 12), { anchor: "center", col: 0, row: 0 })
    const near = at(500, 300)
    assert.equal(near.anchor, "top-left")
    assert.ok(Math.abs(near.cx - 500) <= 38 && Math.abs(near.cy - 300) <= 38)
    const right = at(1700, 900)
    assert.equal(right.anchor, "bottom-right")
    assert.ok(Math.abs(right.cx - 1700) <= 38 && Math.abs(right.cy - 900) <= 38)
    const edge = at(5, 5)
    assert.equal(edge.anchor, "top-left")
    assert.ok(edge.cx > 5 && edge.cy > 5)
})

test("style font is a trimmed family name, empty by default, and long or odd values fall back", () => {
    assert.equal(baseStyle.font, "")
    assert.equal(styleOf({ font: "  Inter  " }, false).font, "Inter")
    assert.equal(styleOf({ font: 3 }, false).font, "")
    assert.deepEqual(styleOf({ font: "x".repeat(81) }, true), {})
})

test("the newer per-type options default on and fall back when invalid", () => {
    assert.equal(validateOptions("weather", {}).icon, true)
    assert.equal(validateOptions("calendar", { outside: false }).outside, false)
    assert.equal(validateOptions("batteries", { text: "no" }).text, true)
    assert.equal(validateOptions("diver", {}).title, true)
    assert.equal(validateOptions("media", { artist: false }).artist, false)
    assert.equal(validateOptions("note", { align: "middle" }).align, "left")
    assert.deepEqual([validateOptions("countdown", {}).align, validateOptions("countdown", {}).caption], ["center", true])
    assert.equal(validateOptions("stack", { dots: false }).dots, false)
    assert.equal(validateOptions("sticker", { fit: "fill" }).fit, "fill")
    assert.equal(validateOptions("sticker", { fit: "zoom" }).fit, "fit")
})

test("the every-type headless run adds every widget type", async () => {
    const { readFileSync } = await import("node:fs")
    const steps = readFileSync(new URL("./headless/widgets-every-type.steps", import.meta.url), "utf8")
    for (const t of Object.keys(TYPES))
        assert.ok(steps.includes("syl widgets add " + t + "\n"), t + " is missing from widgets-every-type.steps")
})
