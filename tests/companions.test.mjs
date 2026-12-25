import test from "node:test"
import assert from "node:assert/strict"
import { createRig, advance, pose, gait, PLAIN } from "../shell/lib/companionsRig.mjs"
import { LEGENDS, LORE, bio, deedsLine } from "../shell/lib/companionsLore.mjs"
import { setMap, locate, hit, pet, feed, setWindows, CAST, DEFAULT_COMPANIONS, ROWS, createWorld, fit, step, save, load, grab, carry, release, poke, summary, readPack, validateCompanions } from "../shell/lib/companions.mjs"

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
    assert.deepEqual([v.fps, v.rate, v.count, v.layer, v.pack, v.screens], [144, 4, 8, "above", "", ["A"]])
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
                assert.ok(Number.isFinite(f.x) && f.x >= -1.5 && f.x <= w.places[f.place].cols + 1.5 && f.y >= 0 && f.y <= ROWS + 1, f.id)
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
    hit(s, f.id, 1)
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

const DESKS = { A: { x: 0, y: 690, w: 1920, h: 1080, cell: 30, ground: 1080 }, B: { x: 1920, y: 0, w: 2560, h: 1440, cell: 30, ground: 1440 } }
const WIDE = [{ name: "A", cols: 64 }, { name: "B", cols: 85 }]

test("a hard throw carries them across uneven screens and back, and walls stop them elsewhere", () => {
    const s = createWorld(31, WIDE, CAST)
    setMap(s, DESKS)
    const f = s.folk[0]
    const fling = (place, x, y, vx, vy) => {
        grab(s, f.id)
        carry(s, f.id, x, y, place)
        release(s, f.id, vx, vy)
        for (let i = 0; i < 90 && f.air; i++) {
            step(s, 1 / 30, calm)
            assert.ok(Number.isFinite(f.x) && f.x >= 0 && f.x <= s.places[f.place].cols && f.y >= 0)
        }
    }
    fling("A", 50, 20, 45, 12)
    assert.equal(f.place, "B")
    assert.equal(f.deeds.flights, 1)
    assert.ok(s.history.some(l => /by air/.test(l.text)))
    fling("B", 10, 20, -45, 12)
    assert.equal(f.place, "A")
    fling("A", 55, 1, 45, 4)
    assert.equal(f.place, "B")
    fling("A", 5, 10, -45, 5)
    assert.equal(f.place, "A")
    assert.deepEqual(locate(s, 1950, 100, "A"), { place: "B", x: 1, y: 1340 / 30 })
    assert.equal(locate(s, 1000, 100, "A").place, "A")
})

test("lore, deeds and history shape the world and survive saving", () => {
    for (const c of CAST) {
        assert.ok(bio(c).length > 80, c.id)
        for (const id of Object.keys(LORE[c.id].ties))
            assert.ok(CAST.some(o => o.id === id))
    }
    const s = createWorld(32, PLACES, CAST)
    assert.ok(s.folk.find(f => f.id === "odo").bonds.bramble > 0.3)
    assert.match(s.history[0].text, /founded by Bramble, .* and Moth/)
    const tales = new Set()
    run(s, 5400, { night: true, pointer: null, mischief: true }, w => {
        const l = w.log[w.log.length - 1]
        if (l !== undefined && /told the tale/.test(l.text))
            tales.add(l.text.replace(/^\w+ /, ""))
    })
    assert.ok(tales.size >= 3 && tales.size <= LEGENDS.length, String(tales.size))
    assert.ok(s.history.length > 3)
    s.hidden = true
    const back = fit(load(save(s)), PLACES, CAST)
    assert.deepEqual(back.history, s.history)
    assert.deepEqual(back.folk.map(f => f.deeds), s.folk.map(f => f.deeds))
    assert.equal(back.hidden, true)
    const old = JSON.parse(save(s))
    delete old.history
    delete old.folk[0].deeds
    assert.deepEqual(load(JSON.stringify(old)).history, [])
    assert.match(deedsLine({ built: 1, races: 2 }), /1 building · won 2 races/)
    assert.equal(readPack(JSON.stringify({ folk: [{ id: "dot", lore: "From afar." }] })).folk[0].lore, "From afar.")
})

const LENGTHS = [[0, 1, 0.62], [1, 3, 0.33], [3, 4, 0.33], [1, 5, 0.33], [5, 6, 0.33], [0, 7, 0.42], [7, 8, 0.42], [0, 9, 0.42], [9, 10, 0.42]]
const sound = (r, slack, what) => {
    for (const [a, b, long] of LENGTHS) {
        const d = Math.hypot(r.q[a][0] - r.q[b][0], r.q[a][1] - r.q[b][1]) / r.u
        assert.ok(Math.abs(d - long) < slack, what + " bone " + a + "-" + b + " is " + d)
    }
}

test("a walking foot stays where it was put down", () => {
    for (const [name, speed] of [["walk", 1.6], ["run", 3.4]]) {
        const r = createRig(0, 0, 40, 1)
        let slid = 0
        let still = 0
        for (let i = 0; i < 240; i++) {
            const was = r.q[8].slice()
            advance(r, { x: r.x + speed / 60 * 40, y: 0, u: 40, mode: name }, 1 / 60)
            sound(r, 0.001, name)
            if (i > 60 && r.q[8][1] > -0.075 * 40 && was[1] > -0.075 * 40) {
                still++
                slid += Math.abs(r.q[8][0] - was[0])
            }
        }
        assert.ok(still > 20, name)
        assert.ok(slid / still < speed / 60 * 40 * 0.35, name + " slides " + slid / still)
    }
})

test("the body holds together when dangled, thrown, dropped and stood back up", () => {
    const r = createRig(0, 0, 40, 1)
    let was = null
    const go = (o, secs) => {
        for (let i = 0; i < secs * 60; i++) {
            const at = typeof o === "function" ? o(i / 60) : o
            advance(r, Object.assign({ u: 40, t: i / 60 }, at), 1 / 60)
            sound(r, at.mode === "down" ? 0.2 : 0.12, at.mode)
            for (const p of r.q)
                assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] < 12, at.mode + " under the floor " + p[1])
            if (was !== null && !r.limp)
                for (let n = 0; n < was.length; n++)
                    assert.ok(Math.hypot(r.q[n][0] - was[n][0], r.q[n][1] - was[n][1]) < 40, at.mode + " jumps")
            was = r.q.map(p => p.slice())
        }
    }
    go({ x: 0, y: 0, mode: "stand" }, 0.5)
    go(t => ({ x: Math.sin(t * 9) * 150, y: -200, mode: "held", floor: 0 }), 2)
    go(t => ({ x: 60 + t * 700, y: Math.min(0, -200 - t * 300 + t * t * 700), mode: "fall", floor: 0, tossed: true, vx: 17 }), 0.8)
    let top = 0
    for (let i = 0; i < 14; i++) {
        go({ x: 620, y: 0, mode: "down", floor: 0 }, 0.1)
        top = Math.min(top, r.q[0][1])
    }
    assert.ok(top > -1.3 * 40, "bounces off the floor by itself " + top)
    assert.ok(r.q[1][1] > -0.6 * 40, "lies down")
    go({ x: 620, y: 0, mode: "rise" }, 0.9)
    go({ x: 620, y: 0, mode: "stand" }, 1)
    assert.ok(r.q[1][1] < -1.4 * 40, "stands again")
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
