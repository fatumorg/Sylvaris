import test from "node:test"
import assert from "node:assert/strict"
import { hit, pet, feed, setWindows, CAST, DEFAULT_COMPANIONS, ROWS, createWorld, fit, step, save, load, grab, carry, release, poke, summary, readPack, validateCompanions } from "../shell/lib/companions.mjs"

const PLACES = [{ name: "A", cols: 106 }, { name: "B", cols: 80 }]
const run = (s, secs, ctx = { night: false, pointer: null, mischief: true }, each = () => {}) => {
    for (let i = 0; i < secs * 10; i++) {
        step(s, 0.1, ctx)
        each(s)
    }
    return s
}

test("settings fall back and clamp", () => {
    assert.deepEqual(validateCompanions({}), DEFAULT_COMPANIONS)
    const v = validateCompanions({ fps: 900, rate: 0, count: 99, layer: "moon", pack: "../x", screens: ["A", 3] })
    assert.deepEqual([v.fps, v.rate, v.count, v.layer, v.pack, v.screens], [60, 4, 8, "above", "", ["A"]])
})

test("they help each other, chase over roofs, feud and rebuild", () => {
    const told = new Set()
    const goals = new Set()
    for (const seed of [11, 12, 13, 14])
        run(createWorld(seed, PLACES, CAST), 5400, undefined, w => {
            for (const f of w.folk)
                goals.add(f.goal)
            for (const l of w.log.slice(-4))
                told.add(l.text.replace(/^\w+ /, ""))
        })
    for (const g of ["supply", "steady", "chase", "revenge", "prank", "race"])
        assert.ok(goals.has(g), g)
    const all = [...told].join("\n")
    for (const line of [/finished a great hall/, /across the roof/, /came down/, /got even/, /truce/, /slipped/])
        assert.match(all, line)
})

test("the same seed tells the same story and other seeds differ", () => {
    const a = run(createWorld(7, PLACES, CAST), 600)
    const b = run(createWorld(7, PLACES, CAST), 600)
    const c = run(createWorld(8, PLACES, CAST), 600)
    assert.equal(save(a), save(b))
    assert.notDeepEqual(a.log.map(l => l.text), c.log.map(l => l.text))
})

test("left alone for two hours they finish shared buildings and keep starting new ones", () => {
    for (const seed of [1, 2, 3]) {
        const told = new Set()
        const goals = new Set()
        const s = run(createWorld(seed, PLACES, CAST), 7200, undefined, w => {
            for (const f of w.folk) {
                goals.add(f.goal)
                assert.ok(Number.isFinite(f.x) && f.x >= 0 && f.x <= w.places[f.place].cols && f.y >= 0 && f.y <= ROWS + 1, f.id)
            }
            if (Math.round(w.t * 10) % 600 === 0)
                for (const p of Object.values(w.places))
                    for (const j of p.projects.filter(j => !j.finished))
                        for (const c of j.cells)
                            if (c.y > 0 && p.blocks[c.x + "," + c.y] !== undefined)
                                assert.ok([[0, -1], [-1, 0], [1, 0]].some(d => p.blocks[(c.x + d[0]) + "," + (c.y + d[1])] !== undefined), "floating block")
            for (const l of w.log.slice(-3))
                told.add(Math.round(l.t) + l.text)
        })
        const lines = [...told]
        assert.ok(lines.filter(l => /finished/.test(l)).length >= 3, "seed " + seed)
        assert.ok(lines.some(l => / and .* finished/.test(l)), "seed " + seed)
        assert.ok(goals.size >= 14, [...goals].join())
        for (const p of Object.values(s.places))
            for (const k of Object.keys(p.blocks))
                assert.ok(p.projects.some(j => j.cells.some(c => c.x + "," + c.y === k)), "orphan block " + k)
    }
})

test("folk act out of step with each other", () => {
    let same = 0
    let total = 0
    run(createWorld(4, PLACES, CAST), 1200, undefined, w => {
        total++
        if (new Set(w.folk.map(f => f.pose + f.since)).size < 4)
            same++
    })
    assert.ok(same / total < 0.05)
})

test("by day most of them are awake", () => {
    let crowd = 0
    run(createWorld(3, PLACES, CAST), 5400, undefined, w => {
        if (w.folk.filter(f => f.pose === "sleep").length > 3)
            crowd++
    })
    assert.ok(crowd / 54000 < 0.03, String(crowd / 54000))
})

test("a world survives saving, and damaged saves are rejected or cleaned", () => {
    const s = run(createWorld(5, PLACES, CAST), 900)
    const back = fit(load(save(s)), PLACES, CAST)
    assert.deepEqual(back.places, s.places)
    assert.deepEqual(back.folk.map(f => f.bonds), s.folk.map(f => f.bonds))
    run(back, 300)
    for (const bad of ["", "{", "[]", "{\"version\":9}", "null"])
        assert.equal(load(bad), null)
    const raw = JSON.parse(save(s))
    raw.folk[0].x = "far"
    raw.places.A.blocks["999,999"] = "clay"
    raw.places.A.blocks["1,1"] = "lava"
    raw.places.A.projects.push({ kind: "constructor", cells: [{ x: 1, y: 1, m: "clay" }] })
    const cleaned = load(JSON.stringify(raw))
    assert.ok(Number.isFinite(cleaned.folk[0].x))
    assert.equal(cleaned.places.A.blocks["999,999"], undefined)
    assert.notEqual(cleaned.places.A.blocks["1,1"], "lava")
    assert.ok(cleaned.places.A.projects.every(j => j.kind !== "constructor"))
})

test("unplugging a screen brings its folk along", () => {
    const s = run(createWorld(6, PLACES, CAST), 60)
    fit(s, [PLACES[0]], CAST)
    assert.ok(s.folk.every(f => f.place === "A"))
    run(s, 60)
    assert.deepEqual(summary(s).places.map(p => p.screen), ["A"])
})

test("folk can be picked up, thrown and poked", () => {
    const s = createWorld(9, PLACES, CAST)
    const f = s.folk[0]
    grab(s, f.id)
    carry(s, f.id, 30, 9)
    step(s, 0.1, {})
    assert.deepEqual([f.x, f.y, f.pose], [30, 9, "held"])
    release(s, f.id, 6, 4)
    run(s, 4)
    assert.equal(f.y, 0)
    assert.ok(f.x > 30)
    f.plan = []
    for (let i = 0; i < 5; i++)
        poke(s, f.id)
    assert.equal(f.emote, "storm")
})

const FRAME = { id: "w", x0: 20, x1: 50, y0: 4, y1: 16 }
const calm = { night: false, pointer: null, mischief: true }

test("put on a window they stay, ride along when it moves and fall when it closes", () => {
    const s = createWorld(21, PLACES, CAST)
    setWindows(s, "A", [FRAME], 40)
    const f = s.folk.find(o => o.place === "A")
    grab(s, f.id)
    carry(s, f.id, 30, 9)
    release(s, f.id, 0, 0)
    run(s, 20, calm)
    assert.deepEqual([f.x, f.y, f.on.id], [30, 9, "w"])
    setWindows(s, "A", [{ id: "w", x0: 25, x1: 55, y0: 6, y1: 18 }], 40)
    assert.deepEqual([f.x, f.y], [35, 11])
    setWindows(s, "A", [], 40)
    run(s, 4, calm)
    assert.deepEqual([f.on, f.y], [null, 0])
})

test("thrown over a window they land on its top edge", () => {
    const s = createWorld(22, PLACES, CAST)
    setWindows(s, "A", [FRAME], 40)
    const f = s.folk.find(o => o.place === "A")
    grab(s, f.id)
    carry(s, f.id, 30, 25)
    release(s, f.id, 4, 2)
    run(s, 3, calm)
    assert.deepEqual([f.on.edge, f.y], ["top", 16])
})

test("left alone they climb windows, use them and come down again", () => {
    const goals = new Set()
    let up = 0
    let down = 0
    const s = createWorld(23, PLACES, CAST)
    setWindows(s, "A", [FRAME], 40)
    run(s, 2400, calm, w => {
        for (const f of w.folk) {
            goals.add(f.goal)
            if (f.on === null)
                down++
            else
                up++
            assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && f.y >= 0 && f.y <= 41)
        }
    })
    for (const g of ["perch", "peek", "knock", "stroll", "leave"])
        assert.ok(goals.has(g), g)
    assert.ok(up > 0 && down > up)
})

test("they come to the pointer, swing from it and bring presents", () => {
    const goals = new Set()
    const s = createWorld(24, PLACES, CAST)
    run(s, 1800, { night: false, mischief: true, pointer: { place: "A", x: 40, y: 4, speed: 0, back: false } }, w => w.folk.forEach(f => goals.add(f.goal)))
    for (const g of ["visit", "ride", "bring"])
        assert.ok(goals.has(g), g)
    assert.ok(summary(s).yours.length > 0)
})

test("a play fight knocks them about, they fight back, and they still like you", () => {
    const s = createWorld(25, PLACES, CAST)
    const f = s.folk[0]
    const poses = new Set()
    for (let i = 0; i < 40; i++) {
        hit(s, f.id, 1)
        run(s, 1, calm, () => poses.add(f.pose))
    }
    run(s, 12, calm, () => poses.add(f.pose))
    for (const p of ["fall", "out", "punch", "wave"])
        assert.ok(poses.has(p), p + " in " + [...poses])
    assert.ok(f.you >= 0.5)
    assert.equal(f.brawl, false)
    const x = createWorld(26, PLACES, CAST)
    const g = x.folk.find(o => o.place === "A")
    for (let i = 0; i < 5; i++)
        step(x, 0.1, { pointer: { place: "A", x: g.x + (i % 2 ? 1 : -1), y: 1, speed: 40, back: false } })
    assert.ok(g.hp < 5)
    pet(s, f.id)
    feed(s, f.id)
    assert.ok(f.needs.food === 1)
})

test("packs keep only safe files and usable folk", () => {
    const poses = { stand: { row: 0, frames: 2 } }
    const p = readPack(JSON.stringify({ name: "Mine", folk: [{ id: "dot", sheet: { file: "dot.png", poses } }, { id: "bad", sheet: { file: "../../secret.png", poses } }, { id: "../up" }, { id: "dot" }] }))
    assert.deepEqual(p.folk.map(f => f.id), ["dot", "bad"])
    assert.equal(p.folk[0].sheet.file, "dot.png")
    assert.equal(p.folk[1].sheet, null)
    assert.equal(readPack("nope").ok, false)
    assert.equal(readPack("{\"folk\":[]}").ok, false)
})
