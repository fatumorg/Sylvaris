import { DEED_KEYS, LEGENDS, LORE } from "./companionsLore.mjs"

export const VERSION = 1
export const MATERIALS = ["reed", "clay", "slate", "glim"]
export const NODE_KINDS = MATERIALS.concat("berry")
export const HEADS = ["sprout", "bell", "acorn", "lantern", "tufts", "moth"]
export const TRAITS = ["diligent", "playful", "curious", "social", "mischief", "grumpy"]
export const CURIOS = ["a brass button", "a striped feather", "a bent key", "a glass marble", "a tiny bell", "a smooth pebble"]
export const LAYERS = ["desktop", "above"]
export const ROWS = 12
export const DEFAULT_COMPANIONS = { count: 5, pack: "", fps: 60, rate: 30, cell: 30, layer: "above", screens: [], workspaces: [], mouse: true, windows: true, mischief: true, away: true }

const SPEED = 2.5
const REACH = 20
const FOND = 0.5
const GRAVITY = 26
const BAG = 6
const LOG = 80
const HISTORY = 120
const MEMORY = 12
const PROJECTS = 6
const WORK = ["build", "gather", "clear", "propose", "retire", "empty"]

export const CAST = [
    { id: "bramble", name: "Bramble", head: "sprout", body: "#3fb3a3", trim: "#d9e7a6", likes: "reed", traits: { diligent: 0.9, playful: 0.4, curious: 0.5, social: 0.6, mischief: 0.1, grumpy: 0.2 } },
    { id: "pim", name: "Pim", head: "acorn", body: "#ec8ea6", trim: "#6b4636", likes: "clay", traits: { diligent: 0.35, playful: 0.95, curious: 0.6, social: 0.8, mischief: 0.85, grumpy: 0.1 } },
    { id: "odo", name: "Odo", head: "bell", body: "#c98457", trim: "#e3c08a", likes: "slate", traits: { diligent: 0.85, playful: 0.2, curious: 0.2, social: 0.35, mischief: 0.05, grumpy: 0.8 } },
    { id: "wick", name: "Wick", head: "lantern", body: "#d8c391", trim: "#ffe7a8", likes: "glim", traits: { diligent: 0.5, playful: 0.5, curious: 0.95, social: 0.5, mischief: 0.3, grumpy: 0.2 } },
    { id: "sorrel", name: "Sorrel", head: "tufts", body: "#93a9c1", trim: "#f2b8a0", likes: "reed", traits: { diligent: 0.65, playful: 0.6, curious: 0.4, social: 0.9, mischief: 0.4, grumpy: 0.3 } },
    { id: "moth", name: "Moth", head: "moth", body: "#b7aec9", trim: "#efe6d2", likes: "glim", traits: { diligent: 0.4, playful: 0.45, curious: 0.8, social: 0.2, mischief: 0.55, grumpy: 0.45 } }
]

function isObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v)
}

function has(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k)
}

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v))
}

function num(v, lo, hi, fallback) {
    return typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback
}

function names(v) {
    return Array.isArray(v) ? v.filter(s => typeof s === "string" && s !== "" && s.length <= 80).slice(0, 32) : []
}

export function validateCompanions(raw) {
    const r = isObject(raw) ? raw : {}
    const d = DEFAULT_COMPANIONS
    return {
        count: Math.round(num(r.count, 1, 8, d.count)),
        pack: typeof r.pack === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(r.pack) ? r.pack : d.pack,
        fps: Math.round(num(r.fps, 5, 144, d.fps)),
        rate: Math.round(num(r.rate, 4, 60, d.rate)),
        cell: Math.round(num(r.cell, 14, 48, d.cell)),
        layer: LAYERS.includes(r.layer) ? r.layer : d.layer,
        screens: names(r.screens),
        workspaces: names(r.workspaces),
        mouse: r.mouse !== false,
        windows: r.windows !== false,
        mischief: r.mischief !== false,
        away: r.away !== false
    }
}

function colour(v, fallback) {
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback
}

function sheet(raw) {
    if (!isObject(raw) || typeof raw.file !== "string" || !/^[A-Za-z0-9_-]{1,60}\.(png|webp)$/.test(raw.file) || !isObject(raw.poses))
        return null
    const poses = {}
    for (const key of Object.keys(raw.poses).slice(0, 32)) {
        const p = raw.poses[key]
        if (/^[a-z]{1,20}$/.test(key) && isObject(p))
            poses[key] = { row: Math.round(num(p.row, 0, 63, 0)), frames: Math.round(num(p.frames, 1, 64, 1)), fps: num(p.fps, 1, 30, 8) }
    }
    if (!has(poses, "stand"))
        return null
    return { file: raw.file, width: Math.round(num(raw.width, 8, 512, 64)), height: Math.round(num(raw.height, 8, 512, 64)), poses: poses }
}

export function readPack(text) {
    let v
    try {
        v = JSON.parse(String(text))
    } catch (e) {
        return { ok: false, error: "pack.json is not valid JSON", name: "", folk: [] }
    }
    if (!isObject(v) || !Array.isArray(v.folk))
        return { ok: false, error: "pack.json needs a folk list", name: "", folk: [] }
    const folk = []
    for (const f of v.folk.slice(0, 8)) {
        if (!isObject(f) || typeof f.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(f.id) || folk.some(o => o.id === f.id))
            continue
        const traits = {}
        for (const t of TRAITS)
            traits[t] = num(isObject(f.traits) ? f.traits[t] : undefined, 0, 1, 0.5)
        folk.push({
            id: f.id,
            name: typeof f.name === "string" && f.name.trim() !== "" ? f.name.trim().slice(0, 40) : f.id,
            head: HEADS.includes(f.head) ? f.head : HEADS[0],
            body: colour(f.body, "#66788c"),
            trim: colour(f.trim, "#efe6d2"),
            likes: MATERIALS.includes(f.likes) ? f.likes : "reed",
            traits: traits,
            lore: typeof f.lore === "string" ? f.lore.trim().slice(0, 600) : "",
            sheet: sheet(f.sheet)
        })
    }
    if (folk.length === 0)
        return { ok: false, error: "pack.json has no usable folk", name: "", folk: [] }
    return { ok: true, error: "", name: typeof v.name === "string" ? v.name.slice(0, 60) : "", folk: folk }
}

export function rnd(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function pick(s, list) {
    return list[Math.floor(rnd(s) * list.length)]
}

function between(s, lo, hi) {
    return lo + rnd(s) * (hi - lo)
}

export const PLANS = {
    hut: s => {
        const w = 5 + Math.floor(rnd(s) * 3)
        const wall = pick(s, ["clay", "reed", "slate"])
        const door = 1 + Math.floor(rnd(s) * (w - 2))
        const cells = []
        for (let y = 0; y < 3; y++)
            for (let x = 0; x < w; x++)
                if (!(x === door && y < 2))
                    cells.push({ x: x, y: y, m: y === 1 && x !== 0 && x !== w - 1 && Math.abs(x - door) === 2 ? "glim" : wall })
        for (let y = 3, inset = 0; w - inset * 2 > 0; y++, inset++)
            for (let x = inset; x < w - inset; x++)
                cells.push({ x: x, y: y, m: wall === "reed" ? "clay" : "reed" })
        return cells
    },
    tower: s => {
        const h = 6 + Math.floor(rnd(s) * 3)
        const cells = []
        for (let y = 0; y < h; y++)
            for (let x = 1; x < 4; x++)
                cells.push({ x: x, y: y, m: x === 2 && y % 3 === 1 ? "glim" : "slate" })
        for (let x = 0; x < 5; x++)
            cells.push({ x: x, y: h, m: "clay" })
        for (const x of [0, 2, 4])
            cells.push({ x: x, y: h + 1, m: "clay" })
        return cells
    },
    arch: s => {
        const w = 7 + Math.floor(rnd(s) * 4)
        const cells = []
        for (let y = 0; y < 3; y++)
            for (const x of [0, 1, w - 2, w - 1])
                cells.push({ x: x, y: y, m: "slate" })
        for (let x = 0; x < w; x++)
            cells.push({ x: x, y: 3, m: "reed" })
        for (const x of [0, w - 1])
            cells.push({ x: x, y: 4, m: "glim" })
        return cells
    },
    steps: s => {
        const h = 3 + Math.floor(rnd(s) * 3)
        const flip = rnd(s) < 0.5
        const cells = []
        for (let y = 0; y < h; y++)
            for (let x = y; x < h; x++)
                cells.push({ x: flip ? h - 1 - x : x, y: y, m: "clay" })
        return cells
    },
    hall: s => {
        const wall = pick(s, ["clay", "slate"])
        const cells = []
        for (let y = 0; y < 4; y++)
            for (let x = 0; x < 11; x++)
                if (!(x === 5 && y < 2))
                    cells.push({ x: x, y: y, m: y === 1 && (x === 2 || x === 8) ? "glim" : wall })
        for (let x = 0; x < 11; x++)
            cells.push({ x: x, y: 4, m: "reed" })
        for (let y = 5; y < 7; y++)
            for (let x = 4; x < 7; x++)
                cells.push({ x: x, y: y, m: wall })
        for (let x = 3; x < 8; x++)
            cells.push({ x: x, y: 7, m: "reed" })
        cells.push({ x: 5, y: 8, m: "glim" })
        return cells
    },
    lamp: () => [{ x: 0, y: 0, m: "slate" }, { x: 0, y: 1, m: "reed" }, { x: 0, y: 2, m: "reed" }, { x: 0, y: 3, m: "glim" }]
}

const key = (x, y) => x + "," + y

function makePlace(s, cols) {
    const place = { cols: cols, blocks: {}, nodes: [], projects: [] }
    const total = clamp(Math.round(cols / 12), 5, 15)
    const kinds = []
    for (let i = 0; i < total; i++)
        kinds.push(NODE_KINDS[i % NODE_KINDS.length])
    for (let i = kinds.length - 1; i > 0; i--) {
        const j = Math.floor(rnd(s) * (i + 1))
        const held = kinds[i]
        kinds[i] = kinds[j]
        kinds[j] = held
    }
    for (let i = 0; i < total; i++)
        place.nodes.push({ kind: kinds[i], x: clamp(Math.floor((i + 0.2 + rnd(s) * 0.3) * cols / total), 0, cols - 1), left: 5, grow: 0 })
    return place
}

function makeFolk(s, c, name) {
    const deeds = {}
    for (const k of DEED_KEYS)
        deeds[k] = 0
    return {
        id: c.id, place: name, x: between(s, 2, s.places[name].cols - 2), y: 0, vx: 0, vy: 0, face: rnd(s) < 0.5 ? -1 : 1,
        pose: "stand", since: s.t, held: false, leap: false, air: false, ladder: false, bag: {}, curio: "", mood: 0.6,
        needs: { energy: between(s, 0.6, 1), food: between(s, 0.6, 1), fun: between(s, 0.3, 0.9), company: between(s, 0.3, 0.9) },
        goal: "", toil: 0, recent: [], plan: [], memory: [], bonds: has(LORE, c.id) ? Object.assign({}, LORE[c.id].ties) : {}, deeds: deeds, emote: "", emoteUntil: 0, seen: 0, you: 0.7, on: null, scared: 0, put: false, hp: 5, brawl: false, side: 0, swings: [], tossed: false, hops: 0, flown: false, flip: false, span: 0.4, floor: 0
    }
}

const castOf = (s, id) => s.cast.find(c => c.id === id)
const nameOf = (s, id) => {
    const c = castOf(s, id)
    return c === undefined ? "someone who moved away" : c.name
}

export function createWorld(seed, places, cast) {
    const s = { version: VERSION, seed: seed | 0, t: 0, next: 1, places: {}, folk: [], log: [], history: [] }
    fit(s, places, cast)
    chronicle(s, "A new settlement was founded by " + listed(s.folk.map(f => nameOf(s, f.id))))
    return s
}

export function fit(s, places, cast) {
    for (const p of places) {
        const cols = clamp(Math.floor(p.cols), 20, 400)
        if (!has(s.places, p.name) || s.places[p.name].cols !== cols)
            s.places[p.name] = makePlace(s, cols)
    }
    s.cast = cast
    s.order = places.map(p => p.name)
    if (s.order.length === 0)
        return s
    s.folk = s.folk.filter(f => cast.some(c => c.id === f.id))
    for (const c of cast)
        if (!s.folk.some(f => f.id === c.id))
            s.folk.push(makeFolk(s, c, s.order[s.folk.length % s.order.length]))
    for (const f of s.folk) {
        if (!s.order.includes(f.place)) {
            f.place = s.order[0]
            f.on = null
            f.leap = false
            f.y = 0
            f.ladder = false
            f.plan = []
        }
        f.x = clamp(f.x, 0.5, s.places[f.place].cols - 0.5)
    }
    return s
}

export function save(s) {
    const out = Object.assign({}, s)
    delete out.cast
    delete out.order
    delete out.falls
    delete out.windows
    delete out.high
    delete out.map
    return JSON.stringify(out)
}

export function load(text) {
    let v
    try {
        v = JSON.parse(String(text))
    } catch (e) {
        return null
    }
    if (!isObject(v) || v.version !== VERSION || !Number.isInteger(v.seed) || !isObject(v.places) || !Array.isArray(v.folk) || !Array.isArray(v.log))
        return null
    const s = { version: VERSION, seed: v.seed, t: num(v.t, 0, 1e12, 0), next: Math.round(num(v.next, 1, 1e9, 1)), places: {}, folk: [], log: [], history: [], tales: Math.round(num(v.tales, 0, 1e6, 0)), hidden: v.hidden === true }
    for (const name of Object.keys(v.places).slice(0, 16)) {
        const p = v.places[name]
        if (!isObject(p) || !isObject(p.blocks) || !Array.isArray(p.nodes) || !Array.isArray(p.projects))
            continue
        const cols = Math.round(num(p.cols, 20, 400, 80))
        const inside = c => isObject(c) && Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.x < cols && c.y >= 0 && c.y < ROWS
        const place = { cols: cols, blocks: {}, nodes: [], projects: [] }
        for (const k of Object.keys(p.blocks).slice(0, cols * ROWS)) {
            const at = /^(\d{1,3}),(\d{1,2})$/.exec(k)
            if (at !== null && Number(at[1]) < cols && Number(at[2]) < ROWS && MATERIALS.includes(p.blocks[k]))
                place.blocks[k] = p.blocks[k]
        }
        place.nodes = p.nodes.filter(n => isObject(n) && NODE_KINDS.includes(n.kind) && Number.isInteger(n.x) && n.x >= 0 && n.x < cols).slice(0, 20).map(n => ({ kind: n.kind, x: n.x, left: Math.round(num(n.left, 0, 5, 5)), grow: num(n.grow, 0, 1e4, 0) }))
        place.projects = p.projects.filter(j => isObject(j) && typeof j.kind === "string" && has(PLANS, j.kind) && Array.isArray(j.cells) && j.cells.length > 0 && j.cells.every(c => inside(c) && MATERIALS.includes(c.m))).slice(0, PROJECTS).map(j => ({
            id: Math.round(num(j.id, 0, 1e9, 0)), kind: j.kind, x: Math.round(num(j.x, 0, cols - 1, 0)), w: Math.round(num(j.w, 1, 30, 1)), cells: j.cells.slice(0, 80).map(c => ({ x: c.x, y: c.y, m: c.m })),
            owner: String(j.owner), state: ["active", "done", "clearing"].includes(j.state) ? j.state : "active", finished: j.finished === true, born: num(j.born, 0, 1e12, 0), hands: names(j.hands)
        }))
        s.places[name] = place
    }
    for (const f of v.folk.slice(0, 16)) {
        if (!isObject(f) || typeof f.id !== "string" || !has(s.places, f.place) || s.folk.some(o => o.id === f.id))
            continue
        const clean = makeFolk(s, f, f.place)
        const n = isObject(f.needs) ? f.needs : {}
        clean.x = num(f.x, 0.5, s.places[f.place].cols - 0.5, clean.x)
        clean.y = num(f.y, 0, ROWS, 0)
        for (const k of Object.keys(clean.needs))
            clean.needs[k] = num(n[k], 0, 1, 0.6)
        clean.mood = num(f.mood, 0, 1, 0.6)
        clean.you = num(f.you, FOND, 1, 0.7)
        for (const m of MATERIALS)
            if (isObject(f.bag) && Number.isInteger(f.bag[m]) && f.bag[m] > 0)
                clean.bag[m] = Math.min(BAG, f.bag[m])
        clean.curio = CURIOS.includes(f.curio) ? f.curio : ""
        if (isObject(f.bonds)) {
            clean.bonds = {}
            for (const k of Object.keys(f.bonds).slice(0, 32))
                clean.bonds[k] = num(f.bonds[k], -1, 1, 0)
        }
        for (const k of DEED_KEYS)
            clean.deeds[k] = Math.round(num(isObject(f.deeds) ? f.deeds[k] : 0, 0, 1e9, 0))
        if (Array.isArray(f.memory))
            clean.memory = f.memory.filter(m => isObject(m) && typeof m.what === "string").slice(-MEMORY).map(m => ({ t: num(m.t, 0, 1e12, 0), what: m.what.slice(0, 40), who: String(m.who || "").slice(0, 40) }))
        s.folk.push(clean)
    }
    const lines = (list, most) => (Array.isArray(list) ? list : []).filter(l => isObject(l) && typeof l.text === "string").slice(-most).map(l => ({ t: num(l.t, 0, 1e12, 0), at: num(l.at, 0, 1e14, 0), text: l.text.slice(0, 200) }))
    s.log = lines(v.log, LOG)
    s.history = lines(v.history, HISTORY)
    s.yours = names(v.yours).filter(c => CURIOS.includes(c))
    return s
}

const KIND_NAMES = { hut: "a hut", tower: "a watchtower", arch: "a bridge", steps: "a staircase", lamp: "a lamp post", hall: "a great hall" }

function tell(s, text) {
    s.log.push({ t: s.t, at: s.now || 0, text: text })
    if (s.log.length > LOG)
        s.log.shift()
}

function chronicle(s, text) {
    s.history.push({ t: s.t, at: s.now || 0, text: text })
    if (s.history.length > HISTORY)
        s.history.splice(1, 1)
}

function listed(all) {
    return all.join(", ").replace(/, ([^,]*)$/, " and $1")
}

function remember(s, f, what, who) {
    f.memory.push({ t: s.t, what: what, who: who || "" })
    if (f.memory.length > MEMORY)
        f.memory.shift()
}

function bond(f, id, by) {
    f.bonds[id] = clamp((f.bonds[id] || 0) + by, -1, 1)
}

function emote(s, f, what, secs) {
    f.emote = what
    f.emoteUntil = s.t + (secs || 2.5)
}

function setPose(s, f, pose) {
    if (f.pose !== pose) {
        f.pose = pose
        f.since = s.t
    }
}

const carried = f => MATERIALS.reduce((n, m) => n + (f.bag[m] || 0), 0)
const dozing = f => f.plan.length > 0 && f.plan[0].do === "sleep"
const free = f => !f.held && !f.air && !f.leap && f.on === null && !dozing(f) && !f.ladder && f.y === 0

export function missing(place, j) {
    return j.cells.filter(c => place.blocks[key(c.x, c.y)] === undefined)
}

function floorAt(place, x, y) {
    const col = Math.floor(x)
    for (let r = Math.min(ROWS, Math.ceil(y - 0.001)); r > 0; r--)
        if (place.blocks[key(col, r - 1)] !== undefined && r <= y + 0.001)
            return r
    return 0
}

const windowsAt = (s, name) => s.windows !== undefined && s.windows[name] !== undefined ? s.windows[name] : []
const highOf = (s, name) => s.high !== undefined && s.high[name] !== undefined ? s.high[name] : ROWS

function ledges(s, name) {
    const out = []
    for (const w of windowsAt(s, name)) {
        if (w.y1 >= 1.5 && w.y1 <= highOf(s, name) - 3.5)
            out.push({ id: w.id, edge: "top", y: w.y1, x0: w.x0, x1: w.x1, w: w })
        if (w.y0 >= 1.5)
            out.push({ id: w.id, edge: "bottom", y: w.y0, x0: w.x0, x1: w.x1, w: w })
    }
    return out
}

function settle(f, w, edge) {
    f.on = { id: w.id, edge: edge, dx: f.x - w.x0, dy: f.y - w.y1, since: 0 }
    f.ladder = false
}

function windowUnder(s, f) {
    return windowsAt(s, f.place).find(w => f.x > w.x0 && f.x < w.x1 && f.y >= w.y0 - 1 && f.y < w.y1)
}

function coveredAt(s, name, x) {
    return windowsAt(s, name).some(w => x > w.x0 && x < w.x1 && w.y0 < 3)
}

export function setWindows(s, name, list, high) {
    if (s.windows === undefined)
        s.windows = {}
    if (s.high === undefined)
        s.high = {}
    if (!has(s.places, name))
        return
    const before = s.windows[name]
    s.windows[name] = list
    s.high[name] = high
    for (const f of s.folk) {
        if (f.place !== name || f.on === null)
            continue
        const w = list.find(o => o.id === f.on.id)
        if (w === undefined) {
            f.on = null
            f.air = true
            f.plan = []
            emote(s, f, "alarm", 2)
            continue
        }
        const x = clamp(w.x0 + f.on.dx, w.x0 + 0.3, w.x1 - 0.3)
        const y = f.on.edge === "bottom" ? w.y0 : Math.max(w.y0, w.y1 + f.on.dy)
        if (Math.abs(x - f.x) + Math.abs(y - f.y) > 1.5) {
            emote(s, f, "alarm", 1.5)
        }
        f.x = clamp(x, 0.5, s.places[name].cols - 0.5)
        f.y = clamp(y, 0, high)
    }
    if (before === undefined || before.length === 0)
        return
    const fresh = list.find(w => !before.some(o => o.id === w.id))
    if (fresh === undefined)
        return
    const mid = (fresh.x0 + fresh.x1) / 2
    const near = s.folk.filter(f => f.place === name && free(f)).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0]
    if (near !== undefined) {
        emote(s, near, "idea")
        near.goal = "perch"
        near.plan = [{ do: "look", left: 0.8 }].concat(perchPlan(s, near, fresh))
    }
}

function perchPlan(s, f, w) {
    const x = clamp(between(s, w.x0 + 1, w.x1 - 1), 1, s.places[f.place].cols - 1)
    const roomy = w.y1 <= highOf(s, f.place) - 3.5 && w.y1 <= REACH
    const low = Math.max(w.y0, 0)
    const y = roomy && rnd(s) < 0.7 ? w.y1 : clamp(between(s, low + 2, low + 9), 1.5, Math.max(1.5, Math.min(REACH, w.y1 - 3)))
    return [{ do: "go", x: x, run: rnd(s) < 0.4 }, { do: "climb", y: y }, { do: "settle", id: w.id }, { do: pick(s, ["knock", "sit", "wave"]), left: between(s, 2, 4) }]
}

function site(s, place, w) {
    const spots = []
    for (let x = 2; x + w < place.cols - 2; x++) {
        const hit = place.nodes.some(n => n.x >= x - 1 && n.x <= x + w) || place.projects.some(j => x < j.x + j.w + 1 && x + w + 1 > j.x)
        if (!hit)
            spots.push(x)
    }
    return spots.length === 0 ? -1 : pick(s, spots)
}

export function propose(s, f, kind) {
    const place = s.places[f.place]
    const cells = PLANS[kind](s)
    const w = 1 + cells.reduce((m, c) => Math.max(m, c.x), 0)
    const x = place.projects.length >= PROJECTS ? -1 : site(s, place, w)
    if (x < 0)
        return null
    const j = { id: s.next++, kind: kind, x: x, w: w, cells: cells.map(c => ({ x: c.x + x, y: c.y, m: c.m })), owner: f.id, state: "active", finished: false, born: s.t, hands: [] }
    place.projects.push(j)
    tell(s, nameOf(s, f.id) + " started " + KIND_NAMES[kind])
    remember(s, f, "started " + kind)
    emote(s, f, "idea")
    return j
}

function claimed(s, f, c) {
    return s.folk.some(o => o !== f && o.place === f.place && o.plan.some(p => (p.do === "lay" || p.do === "lift") && p.x === c.x && p.y === c.y))
}

function rests(place, c, extra) {
    const at = (x, y) => place.blocks[key(x, y)] !== undefined || extra[key(x, y)] === true
    return c.y === 0 || at(c.x, c.y - 1) || at(c.x - 1, c.y) || at(c.x + 1, c.y)
}

function buildPlan(s, f, j) {
    const place = s.places[f.place]
    const plan = []
    const bag = Object.assign({}, f.bag)
    let count = 0
    const gaps = missing(place, j).filter(c => !claimed(s, f, c))
    const soon = {}
    for (const c of gaps) {
        if (!rests(place, c, soon) || count >= BAG || !(bag[c.m] > 0))
            continue
        bag[c.m]--
        soon[key(c.x, c.y)] = true
        count++
        plan.push({ do: "go", x: c.x + 0.5 }, { do: "climb", y: Math.max(0, c.y - 1) }, { do: "lay", x: c.x, y: c.y, m: c.m, job: j.id, left: 0.9 }, { do: "climb", y: 0 })
    }
    return plan
}

function wantedMaterial(s, f, j) {
    const place = s.places[f.place]
    const need = {}
    const gaps = missing(place, j)
    const ready = gaps.filter(c => rests(place, c, {}))
    for (const c of ready.some(c => !(f.bag[c.m] > 0)) ? ready : gaps)
        need[c.m] = (need[c.m] || 0) + 1
    const open = Object.keys(need).filter(m => need[m] > (f.bag[m] || 0) && place.nodes.some(n => n.kind === m && n.left > 0))
    if (open.length === 0)
        return ""
    const likes = castOf(s, f.id).likes
    return open.includes(likes) ? likes : open[0]
}

function nearestNode(place, f, kind) {
    return place.nodes.filter(n => n.kind === kind && n.left > 0).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0]
}

function gatherPlan(s, f, material) {
    const n = nearestNode(s.places[f.place], f, material)
    if (n === undefined)
        return []
    const plan = [{ do: "go", x: n.x + 0.5 }]
    for (let i = Math.min(n.left, BAG - carried(f)); i > 0; i--)
        plan.push({ do: "gather", x: n.x, left: 1.3 })
    return plan
}

function others(s, f) {
    return s.folk.filter(o => o !== f && o.place === f.place && free(o))
}

function roof(place, j) {
    const tops = []
    for (let x = j.x; x < j.x + j.w; x++) {
        let y = 0
        for (let r = 0; r < ROWS; r++)
            if (place.blocks[key(x, r)] !== undefined)
                y = r + 1
        if (y > 0)
            tops.push({ do: "jump", x: x + 0.5, y: y })
    }
    return tops
}

function helped(s, f) {
    return s.folk.some(o => o !== f && o.place === f.place && o.plan.length > 0 && o.plan[0].do === "steady" && o.plan[0].who === f.id && o.pose === "steady")
}

export function topple(s, name, j, cut, why) {
    const place = s.places[name]
    const lost = j.cells.filter(c => c.y >= cut && place.blocks[key(c.x, c.y)] !== undefined)
    if (lost.length === 0 || j.state === "clearing")
        return
    if (s.falls === undefined)
        s.falls = []
    for (const c of lost) {
        s.falls.push({ place: name, x: c.x, y: c.y, m: place.blocks[key(c.x, c.y)], t: s.t, vx: between(s, -3, 3) })
        delete place.blocks[key(c.x, c.y)]
    }
    s.falls = s.falls.slice(-40)
    j.state = "active"
    chronicle(s, "The top of " + nameOf(s, j.owner) + "'s " + j.kind + " came down")
    tell(s, why + ", and the top of " + nameOf(s, j.owner) + "'s " + j.kind + " came down")
    for (const o of s.folk)
        if (o.place === name && free(o) && Math.abs(o.x - j.x - j.w / 2) < 12) {
            emote(s, o, o.id === j.owner ? "storm" : "alarm", 3)
            o.plan = [{ do: "look", left: 1.5 }]
        }
}

function perched(s, f, ctx) {
    const w = windowsAt(s, f.place).find(o => o.id === f.on.id)
    const t = castOf(s, f.id).traits
    const stay = f.put ? 100 : 40
    const out = [
        { goal: "perch", score: 0.6, make: () => [{ do: "sit", left: between(s, 5, 12) }] },
        { goal: "peek", score: 0.45 + t.curious * 0.3, make: () => [{ do: "peek", left: between(s, 2, 5) }] },
        { goal: "knock", score: 0.3 + t.mischief * 0.4, make: () => [{ do: "knock", left: between(s, 1.5, 3) }] },
        { goal: "greet", score: ctx.pointer ? 0.35 + f.you * 0.5 : 0, make: () => {
            return [{ do: "wave", left: 2.5 }]
        } },
        { goal: "dance", score: (1 - f.needs.fun) * t.playful * 0.9, make: () => [{ do: "dance", left: between(s, 3, 7) }] },
        { goal: "sleep", score: Math.pow(1 - f.needs.energy, 2) * 2 + (ctx.night ? 0.3 : 0), make: () => [{ do: "sleep", left: between(s, 25, 60) }] },
        { goal: "leave", score: f.on.since > stay ? 0.4 + (f.on.since - stay) / 60 : f.needs.food < 0.15 ? 1.5 : 0, make: () => [{ do: "off", left: 0.6 }] }
    ]
    if (w !== undefined && f.on.edge !== "perch")
        out.push({ goal: "stroll", score: 0.75, make: () => [{ do: "stroll", x: between(s, w.x0 + 0.5, w.x1 - 0.5) }] })
    return out
}

export function choices(s, f, ctx) {
    if (f.on !== null)
        return perched(s, f, ctx)
    const place = s.places[f.place]
    const t = castOf(s, f.id).traits
    const n = f.needs
    const out = []
    const add = (goal, score, make) => out.push({ goal: goal, score: score, make: make })
    const near = others(s, f)
    const edge = x => clamp(x, 1, place.cols - 1)

    const nappers = s.folk.filter(dozing).length
    add("sleep", Math.pow(1 - n.energy, 2) * 2.2 * (ctx.night || nappers < 2 || n.energy < 0.1 ? 1 : 0.3) + (ctx.night && f.id !== "moth" ? 0.35 : 0), () => {
        const home = place.projects.find(j => j.kind === "hut" && j.state === "done" && (j.owner === f.id || (f.bonds[j.owner] || 0) > 0.3))
        const plan = home === undefined ? [] : [{ do: "go", x: home.x + 1 + rnd(s) * (home.w - 2) }]
        return plan.concat({ do: "sleep", left: between(s, 25, 60) })
    })
    if (place.nodes.some(b => b.kind === "berry" && b.left > 0))
        add("eat", Math.pow(1 - n.food, 2) * 2.4, () => [{ do: "go", x: nearestNode(place, f, "berry").x + 0.5 }, { do: "eat", x: nearestNode(place, f, "berry").x, left: 3 }])
    add("wander", 0.25 + t.curious * 0.35, () => [{ do: "go", x: edge(f.x + between(s, -18, 18)) }, { do: "look", left: between(s, 1, 4) }])
    add("sit", 0.18 + t.grumpy * 0.15, () => [{ do: "sit", left: between(s, 5, 14) }])
    add("dance", (1 - n.fun) * (0.3 + t.playful * 0.5), () => [{ do: "dance", left: between(s, 4, 9) }])
    add("search", t.curious * (f.curio === "" ? 0.5 : 0.1), () => [{ do: "go", x: edge(between(s, 1, place.cols - 1)) }, { do: "search", left: 3 }])

    const active = place.projects.filter(j => j.state === "active")
    const done = place.projects.filter(j => j.state === "done")
    const keen = j => 0.45 + t.diligent * 0.6 + (j.owner === f.id ? 0.3 : clamp(f.bonds[j.owner] || 0, -0.4, 0.4)) + (j.hands.includes(f.id) ? 0.1 : 0)
    const job = active.slice().sort((a, b) => keen(b) - keen(a))[0]
    if (job !== undefined) {
        const plan = buildPlan(s, f, job)
        const lacking = wantedMaterial(s, f, job)
        if (plan.length > 0 && (carried(f) >= 3 || lacking === ""))
            add("build", keen(job) + 0.25, () => plan)
        else if (lacking !== "" && carried(f) < BAG)
            add("gather", keen(job), () => gatherPlan(s, f, lacking))
        else if (carried(f) >= BAG)
            add("empty", 0.7, () => [{ do: "empty", left: 1.2 }])
    }
    if (job !== undefined) {
        const mate = near.find(o => job.hands.includes(o.id) && missing(place, job).some(c => (f.bag[c.m] || 0) > 0 && !(o.bag[c.m] > 0)) && carried(o) < BAG && (f.bonds[o.id] || 0) >= 0)
        if (mate !== undefined)
            add("supply", 0.4 + t.social * 0.5, () => [{ do: "meet", who: mate.id, left: 14 }, { do: "hand", who: mate.id, job: job.id, left: 1.2 }])
    }
    const high = s.folk.find(o => o !== f && o.place === f.place && o.ladder && ["build", "clear"].includes(o.goal) && (f.bonds[o.id] || 0) >= 0 && !helped(s, o))
    if (high !== undefined)
        add("steady", 0.6 + t.social * 0.5 + t.diligent * 0.2, () => [{ do: "go", x: edge(high.x + (f.x < high.x ? -0.7 : 0.7)) }, { do: "steady", who: high.id, left: 20 }])
    if (active.length < 2 && place.projects.length < PROJECTS)
        add("propose", 0.3 + t.diligent * 0.45 + (active.length === 0 ? 0.3 : 0), () => {
            const homeless = !place.projects.some(j => j.kind === "hut" && j.owner === f.id)
            const crew = near.filter(o => (f.bonds[o.id] || 0) >= 0)
            const grand = crew.length >= 2 && !place.projects.some(j => j.kind === "hall") && rnd(s) < 0.35
            const j = propose(s, f, grand ? "hall" : homeless && rnd(s) < 0.6 ? "hut" : pick(s, Object.keys(PLANS).filter(k => k !== "hall")))
            if (j !== null && grand) {
                tell(s, nameOf(s, f.id) + " called everyone over to help")
                for (const o of crew) {
                    j.hands.push(o.id)
                    o.plan = [{ do: "go", x: edge(j.x + between(s, 0, j.w)), run: true }, { do: "cheer", left: 2 }]
                }
            }
            return j === null ? [{ do: "look", left: 2 }] : [{ do: "go", x: j.x + 0.5 }, { do: "cheer", left: 2 }]
        })
    const crowded = place.projects.length >= PROJECTS || done.length >= 3 && place.projects.reduce((w, j) => w + j.w + 1, 0) > place.cols * 0.5
    const old = done.filter(j => s.t - j.born > 4500).sort((a, b) => a.born - b.born)[0]
    if (crowded && old !== undefined && !place.projects.some(j => j.state === "clearing"))
        add("retire", 0.5 + t.diligent * 0.3, () => {
            old.state = "clearing"
            tell(s, nameOf(s, f.id) + " decided the old " + old.kind + " should make room for something new")
            return [{ do: "go", x: old.x + 0.5 }, { do: "look", left: 2 }]
        })
    const clearing = place.projects.find(j => j.state === "clearing")
    if (clearing !== undefined) {
        const left = clearing.cells.filter(c => place.blocks[key(c.x, c.y)] !== undefined && !claimed(s, f, c)).sort((a, b) => b.y - a.y)[0]
        if (left !== undefined)
            add("clear", 0.5 + t.diligent * 0.5, () => [{ do: "go", x: left.x + 0.5 }, { do: "climb", y: left.y }, { do: "lift", x: left.x, y: left.y, left: 0.6 }, { do: "climb", y: 0 }])
    }
    if (done.length > 0) {
        const j = pick(s, done)
        const top = j.cells.reduce((a, c) => c.y > a.y ? c : a, j.cells[0])
        if (place.blocks[key(top.x, top.y)] !== undefined)
            add("climb", 0.1 + t.curious * 0.25, () => [{ do: "go", x: top.x + 0.5 }, { do: "climb", y: top.y + 1 }, { do: "view", left: between(s, 4, 12) }])
        if (ctx.mischief && j.owner !== f.id)
            add("prank", t.mischief * 0.55 - Math.max(0, f.bonds[j.owner] || 0) * 0.2, () => [{ do: "go", x: top.x + 0.5, sneak: true }, { do: "climb", y: top.y }, { do: "lift", x: top.x, y: top.y, left: 1, prank: j.owner }, { do: "climb", y: 0 }, { do: "go", x: edge(f.x + between(s, -20, 20)), run: true }, { do: "giggle", left: 2 }])
    }
    const foe = f.memory.slice().reverse().find(m => m.what === "was pranked")
    const target = foe === undefined ? undefined : done.find(j => j.owner === foe.who)
    if (ctx.mischief && target !== undefined) {
        const spot = roof(place, target).sort((a, b) => b.y - a.y)[0]
        if (spot !== undefined)
            add("revenge", 0.35 + t.grumpy * 0.4 + t.mischief * 0.3, () => [{ do: "go", x: spot.x, sneak: true }, { do: "climb", y: spot.y - 1 }, { do: "lift", x: Math.floor(spot.x), y: spot.y - 1, left: 1, prank: foe.who, even: true }, { do: "climb", y: 0 }, { do: "go", x: edge(f.x + between(s, -20, 20)), run: true }, { do: "giggle", left: 2 }])
    }
    if (near.length > 0 && done.length > 0) {
        const o = pick(s, near)
        const j = pick(s, done)
        const tops = roof(place, j)
        if (tops.length > 2)
            add("chase", (1 - n.fun) * (0.25 + t.playful * 0.75), () => {
                const left = Math.abs(f.x - tops[0].x) < Math.abs(f.x - tops[tops.length - 1].x)
                const path = left ? tops : tops.reverse()
                const off = edge(path[path.length - 1].x + (left ? 2.5 : -2.5))
                const route = () => [{ do: "go", x: path[0].x, run: true }, { do: "climb", y: path[0].y }].concat(path.slice(1).map(p => Object.assign({}, p)), { do: "jump", x: off, y: 0, off: j.id })
                o.goal = "chase"
                o.plan = route().concat({ do: "giggle", left: 2 })
                tell(s, nameOf(s, f.id) + " chased " + nameOf(s, o.id) + " across the roof of a " + j.kind)
                return [{ do: "point", left: 0.9 }].concat(route(), { do: "cheer", left: 2 })
            })
    }
    if (near.length > 0) {
        const o = near.slice().sort((a, b) => (f.bonds[b.id] || 0) + rnd(s) - (f.bonds[a.id] || 0) - rnd(s))[0]
        add("chat", (1 - n.company) * (0.4 + t.social * 0.8), () => [{ do: "meet", who: o.id, left: 14 }, { do: "talk", who: o.id, left: between(s, 3, 7) }])
        add("tag", (1 - n.fun) * (0.2 + t.playful * 0.8), () => [{ do: "meet", who: o.id, left: 14 }, { do: "tag", who: o.id, left: 12 }])
        add("race", (1 - n.fun) * t.playful * 0.7, () => [{ do: "meet", who: o.id, left: 14 }, { do: "race", who: o.id, x: edge(f.x < place.cols / 2 ? f.x + between(s, 10, 25) : f.x - between(s, 10, 25)) }])
        if (f.curio !== "" && (f.bonds[o.id] || 0) > 0.15 && !f.memory.some(m => m.what === "was given " + f.curio))
            add("gift", 0.35 + t.social * 0.4, () => [{ do: "meet", who: o.id, left: 14 }, { do: "gift", who: o.id, left: 2 }])
    }
    if (near.length > 0)
        add("tale", (ctx.night ? 0.45 : 0.1) + t.social * 0.2 + (f.id === "wick" ? 0.25 : 0), () => {
            const crowd = near.slice().sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x)).slice(0, 3)
            crowd.forEach((o, i) => {
                const side = f.x < 6 ? 1 : f.x > place.cols - 6 ? -1 : o.x < f.x ? -1 : 1
                const at = edge(f.x + side * (2 + i * 1.3))
                o.goal = "hear"
                o.plan = [{ do: "go", x: at }, { do: "turn", x: f.x }, { do: "hear", left: 11 }]
            })
            f.face = crowd[0].x < f.x ? -1 : 1
            return [{ do: "wave", left: 1.5 }, { do: "tale", left: 13 }, { do: "sit", left: 3 }]
        })
    if (s.order.length > 1)
        add("travel", t.curious * 0.22, () => {
            const i = s.order.indexOf(f.place)
            const right = i === 0 || i < s.order.length - 1 && rnd(s) < 0.5
            return [{ do: "go", x: right ? place.cols - 0.5 : 0.5, run: rnd(s) < 0.3 }, { do: "travel", to: s.order[right ? i + 1 : i - 1], right: right }]
        })
    const frames = windowsAt(s, f.place).filter(w => w.x1 - w.x0 > 3)
    if (frames.length > 0)
        add("perch", 0.45 + t.curious * 0.45, () => perchPlan(s, f, pick(s, frames)))
    if (coveredAt(s, f.place, f.x))
        for (const o of out)
            if (WORK.includes(o.goal))
                o.score *= 0.55
    const you = ctx.pointer
    if (you && you.place === f.place && f.curio !== "" && f.you > 0.35)
        add("bring", 0.5 + t.social * 0.5, () => [{ do: "go", x: edge(you.x) }, { do: "bring", left: 2.5 }])
    if (you && you.place === f.place && you.y < 5.5 && s.t - f.seen > 60)
        add("ride", 0.2 + t.playful * 0.6 + f.you * 0.3, () => {
            f.seen = s.t
            return [{ do: "go", x: edge(you.x), run: true }, { do: "ride", left: 5 }]
        })
    if (you && you.place === f.place && s.t - f.seen > 25)
        add("visit", 0.35 + t.curious * 0.4 + f.you * 0.6, () => {
            f.seen = s.t
            return [{ do: "go", x: edge(you.x + (f.x < you.x ? -1.5 : 1.5)), run: Math.abs(you.x - f.x) > 8 }, { do: "wave", left: 2.5 }, { do: "watch", left: between(s, 3, 7) }]
        })
    return out
}

function think(s, f, ctx) {
    const list = choices(s, f, ctx)
    let best = null
    let top = -Infinity
    for (const o of list) {
        const stale = WORK.includes(o.goal) ? Math.max(0.25, 1.1 - f.toil * 0.14) : f.recent.includes(o.goal) && o.goal !== "sleep" && o.goal !== "eat" ? 0.45 : 1
        const score = o.score * stale + rnd(s) * 0.3
        if (score > top) {
            top = score
            best = o
        }
    }
    f.goal = best.goal
    f.toil = WORK.includes(best.goal) ? Math.min(8, f.toil + 1) : Math.max(0, f.toil - 1.5)
    f.recent.push(best.goal)
    if (f.recent.length > 3)
        f.recent.shift()
    f.plan = best.make()
}

function drop(s, f) {
    f.plan = []
    f.leap = false
    f.ladder = false
    f.air = f.y > floorAt(s.places[f.place], f.x, f.y)
}

function toward(s, f, x, speed, dt, pose) {
    const d = x - f.x
    if (Math.abs(d) <= speed * dt) {
        f.x = x
        return true
    }
    f.face = d < 0 ? -1 : 1
    f.x += f.face * speed * dt
    setPose(s, f, pose)
    return false
}

function talkOver(s, f, o) {
    const a = castOf(s, f.id).traits
    const b = castOf(s, o.id).traits
    const alike = 1 - (Math.abs(a.playful - b.playful) + Math.abs(a.diligent - b.diligent)) / 2
    const grudge = f.memory.some(m => m.what === "was pranked" && m.who === o.id) ? 0.35 : 0
    const warm = alike * 0.5 + (f.bonds[o.id] || 0) * 0.4 + rnd(s) * 0.7 - (a.grumpy + b.grumpy) * 0.18 - grudge
    f.needs.company = o.needs.company = 1
    if (warm < 0.2) {
        bond(f, o.id, -0.12)
        bond(o, f.id, -0.12)
        emote(s, f, "storm")
        emote(s, o, "storm")
        remember(s, f, "argued", o.id)
        remember(s, o, "argued", f.id)
        tell(s, nameOf(s, f.id) + " and " + nameOf(s, o.id) + " had an argument")
        o.plan = [{ do: "go", x: clamp(o.x + (o.x < f.x ? -8 : 8), 1, s.places[o.place].cols - 1) }, { do: "sulk", left: 5 }]
        return
    }
    const sore = (x, y) => x.memory.some(m => m.what === "was pranked" && m.who === y.id)
    if (sore(f, o) || sore(o, f)) {
        f.memory = f.memory.filter(m => !(m.what === "was pranked" && m.who === o.id))
        o.memory = o.memory.filter(m => !(m.what === "was pranked" && m.who === f.id))
        tell(s, nameOf(s, f.id) + " and " + nameOf(s, o.id) + " called a truce")
        chronicle(s, nameOf(s, f.id) + " and " + nameOf(s, o.id) + " buried a feud")
    }
    const before = f.bonds[o.id] || 0
    bond(f, o.id, 0.1)
    bond(o, f.id, 0.1)
    emote(s, f, "heart")
    emote(s, o, "heart")
    if (before < 0.5 && f.bonds[o.id] >= 0.5) {
        tell(s, nameOf(s, f.id) + " and " + nameOf(s, o.id) + " became good friends")
        chronicle(s, nameOf(s, f.id) + " and " + nameOf(s, o.id) + " became good friends")
    }
}

function lift(s, f, k) {
    const place = s.places[f.place]
    const m = place.blocks[key(k.x, k.y)]
    if (m === undefined)
        return
    delete place.blocks[key(k.x, k.y)]
    if (carried(f) < BAG)
        f.bag[m] = (f.bag[m] || 0) + 1
    const j = place.projects.find(p => p.cells.some(c => c.x === k.x && c.y === k.y))
    if (j === undefined)
        return
    if (j.state === "clearing") {
        if (missing(place, j).length === j.cells.length) {
            place.projects.splice(place.projects.indexOf(j), 1)
            tell(s, nameOf(s, f.id) + " cleared the last of the old " + j.kind)
        }
        return
    }
    j.state = "active"
    if (k.prank === undefined)
        return
    f.needs.fun = 1
    if (k.even === true) {
        const at = f.memory.findIndex(m => m.what === "was pranked" && m.who === k.prank)
        if (at >= 0)
            f.memory.splice(at, 1)
    }
    if (["tower", "hall", "hut"].includes(j.kind) && rnd(s) < (k.even === true ? 0.4 : 0.2))
        topple(s, f.place, j, Math.max(2, k.y - 2), nameOf(s, f.id) + " pulled out the wrong block")
    else
        tell(s, nameOf(s, f.id) + (k.even === true ? " got even and took a block off " : " sneaked a block off ") + nameOf(s, k.prank) + "'s " + j.kind)
    const victim = s.folk.find(o => o.id === k.prank)
    if (victim !== undefined) {
        bond(victim, f.id, -0.15)
        remember(s, victim, "was pranked", f.id)
        if (victim.place === f.place && free(victim) && Math.abs(victim.x - f.x) < 12) {
            emote(s, victim, "storm", 4)
            victim.plan = [{ do: "meet", who: f.id, left: 6, run: true }, { do: "sulk", left: 2 }]
        }
    }
}

function lay(s, f, k) {
    const place = s.places[f.place]
    const j = place.projects.find(p => p.id === k.job)
    if (j === undefined || j.state !== "active" || !rests(place, k, {}) || place.blocks[key(k.x, k.y)] !== undefined || !(f.bag[k.m] > 0))
        return
    f.bag[k.m]--
    place.blocks[key(k.x, k.y)] = k.m
    if (!j.hands.includes(f.id))
        j.hands.push(f.id)
    if (missing(place, j).length > 0)
        return
    j.state = "done"
    if (j.finished) {
        tell(s, nameOf(s, f.id) + " repaired " + (j.owner === f.id ? "their own " : nameOf(s, j.owner) + "'s ") + j.kind)
        if (j.owner !== f.id) {
            const o = s.folk.find(x => x.id === j.owner)
            if (o !== undefined)
                bond(o, f.id, 0.15)
        }
        return
    }
    j.finished = true
    if (j.kind === "hall" || j.kind === "tower" || j.kind === "arch" || !s.history.some(l => l.text.includes("the first " + j.kind)))
        chronicle(s, listed(j.hands.map(id => nameOf(s, id))) + " raised " + (s.history.some(l => l.text.includes("the first " + j.kind)) ? KIND_NAMES[j.kind] : "the first " + (j.kind === "arch" ? "arch, a bridge that stood" : j.kind)))
    tell(s, listed(j.hands.map(id => nameOf(s, id))) + " finished " + KIND_NAMES[j.kind])
    for (const id of j.hands) {
        const h = s.folk.find(o => o.id === id)
        if (h === undefined)
            continue
        h.mood = 1
        h.deeds.built++
        emote(s, h, "spark", 4)
        remember(s, h, "finished " + j.kind)
        for (const other of j.hands)
            if (other !== id)
                bond(h, other, 0.12)
        if (h !== f && h.place === f.place && free(h))
            h.plan = [{ do: "cheer", left: 3 }]
    }
    f.plan.push({ do: "cheer", left: 3 })
}

const POSES = { sleep: "sleep", eat: "eat", look: "look", sit: "sit", dance: "dance", search: "search", gather: "gather", lay: "lay", lift: "lay", cheer: "cheer", talk: "talk", wave: "wave", giggle: "laugh", sulk: "sulk", view: "sit", gift: "offer", empty: "search", hand: "offer", bring: "offer", knock: "knock", peek: "peek", watch: "look", off: "point", petted: "petted", out: "out", peace: "wave", treat: "eat", land: "land", down: "down", rise: "rise", tale: "talk", hear: "sit", skid: "skid", trip: "trip", point: "point" }

function finish(s, f, k) {
    const place = s.places[f.place]
    const n = f.needs
    if (k.do === "tale") {
        const l = LEGENDS[(s.tales || 0) % LEGENDS.length]
        s.tales = (s.tales || 0) + 1
        f.deeds.tales++
        n.company = 1
        tell(s, nameOf(s, f.id) + " told the tale of " + l.name)
    } else if (k.do === "hear")
        n.company = n.fun = 1
    else if (k.do === "trip")
        f.plan.unshift({ do: "rise", left: 0.8 })
    else if (k.do === "off") {
        f.skip = f.on === null ? "" : f.on.id
        f.on = null
        f.put = false
        f.air = true
        f.vy = 7
        f.vx = f.face * 3
    } else if (k.do === "peace") {
        f.brawl = false
        f.hp = Math.max(f.hp, 3)
        f.needs.fun = 1
        emote(s, f, "heart", 3)
    } else if (k.do === "bring") {
        if (f.curio === "")
            return
        if (s.yours === undefined)
            s.yours = []
        s.yours = s.yours.concat([f.curio]).slice(-32)
        tell(s, nameOf(s, f.id) + " brought you " + f.curio)
        emote(s, f, "heart")
        f.curio = ""
        f.you = Math.min(1, f.you + 0.1)
    } else if (k.do === "lay")
        lay(s, f, k)
    else if (k.do === "hand") {
        const o = s.folk.find(x => x.id === k.who)
        const j = place.projects.find(p => p.id === k.job)
        if (o === undefined || j === undefined || o.place !== f.place || Math.abs(o.x - f.x) > 3)
            return
        for (const c of missing(place, j))
            if (f.bag[c.m] > 0 && carried(o) < BAG) {
                f.bag[c.m]--
                o.bag[c.m] = (o.bag[c.m] || 0) + 1
            }
        bond(o, f.id, 0.06)
        bond(f, o.id, 0.04)
        emote(s, o, "spark")
        o.goal = "build"
        o.plan = buildPlan(s, o, j)
    }
    else if (k.do === "lift")
        lift(s, f, k)
    else if (k.do === "empty")
        f.bag = {}
    else if (k.do === "gather" || k.do === "eat") {
        const node = place.nodes.find(o => o.x === k.x)
        if (node === undefined || node.left <= 0)
            return
        node.left--
        if (k.do === "eat")
            n.food = Math.min(1, n.food + 0.6)
        else if (carried(f) < BAG)
            f.bag[node.kind] = (f.bag[node.kind] || 0) + 1
    } else if (k.do === "sleep") {
        n.energy = 1
        emote(s, f, "", 0)
    } else if (k.do === "dance" || k.do === "view")
        n.fun = Math.min(1, n.fun + 0.6)
    else if (k.do === "search" && f.curio === "" && rnd(s) < 0.35) {
        f.curio = pick(s, CURIOS)
        f.deeds.finds++
        emote(s, f, "idea")
        remember(s, f, "found " + f.curio)
        tell(s, nameOf(s, f.id) + " found " + f.curio)
    } else if (k.do === "talk" || k.do === "gift") {
        const o = s.folk.find(x => x.id === k.who)
        if (o === undefined || o.place !== f.place || Math.abs(o.x - f.x) > 3)
            return
        if (k.do === "talk") {
            talkOver(s, f, o)
            return
        }
        tell(s, nameOf(s, f.id) + " gave " + nameOf(s, o.id) + " " + f.curio)
        remember(s, o, "was given " + f.curio, f.id)
        if (o.curio === "")
            o.curio = f.curio
        f.curio = ""
        bond(o, f.id, 0.25)
        bond(f, o.id, 0.1)
        emote(s, o, "heart")
    }
}

function perform(s, f, dt, ctx) {
    const place = s.places[f.place]
    const k = f.plan[0]
    const o = k.who === undefined ? undefined : s.folk.find(x => x.id === k.who)
    if (k.who !== undefined && (o === undefined || o.place !== f.place || k.do !== "steady" && !free(o))) {
        f.plan = []
        return
    }
    const pace = SPEED * (0.8 + f.needs.energy * 0.4)
    if (k.do === "go") {
        if (f.y > 0) {
            f.y = Math.max(0, f.y - 4 * dt)
            f.ladder = f.y > 0
            setPose(s, f, "climb")
            return
        }
        f.ladder = false
        if (k.run && rnd(s) < dt * 0.05) {
            emote(s, f, "dizzy", 2)
            f.plan.unshift({ do: "trip", left: 1.5 })
            return
        }
        if (toward(s, f, clamp(k.x, 0.5, place.cols - 0.5), k.run ? pace * 2 : k.sneak ? pace * 0.6 : pace, dt, k.run ? "run" : k.sneak ? "sneak" : "walk")) {
            f.plan.shift()
            if (k.run)
                f.plan.unshift({ do: "skid", left: 0.4 })
        }
    } else if (k.do === "turn") {
        f.face = k.x < f.x ? -1 : 1
        f.plan.shift()
    } else if (k.do === "down" || k.do === "out") {
        setPose(s, f, k.do)
        f.x += f.vx * dt
        f.vx *= Math.exp(-3.5 * dt)
        if (f.x < 0.5 || f.x > place.cols - 0.5) {
            f.x = clamp(f.x, 0.5, place.cols - 0.5)
            f.vx = 0
        }
        if (f.on !== null) {
            const w = windowsAt(s, f.place).find(o => o.id === f.on.id)
            if (w === undefined || f.x < w.x0 || f.x > w.x1) {
                f.on = null
                f.air = true
                return
            }
            f.on.dx = f.x - w.x0
        }
        k.left -= dt
        if (k.left <= 0) {
            f.vx = 0
            f.plan.shift()
        }
    } else if (k.do === "jump") {
        if (k.t === undefined) {
            if (f.pose !== "leap") {
                k.wait = (k.wait === undefined ? 0.16 : k.wait) - dt
                f.face = k.x < f.x ? -1 : 1
                if (k.wait > 0) {
                    setPose(s, f, "crouch")
                    return
                }
            }
            k.t = 0
            k.x0 = f.x
            k.y0 = f.y
            k.span = 0.38 + Math.abs(k.x - f.x) * 0.05 + Math.abs(k.y - f.y) * 0.05
            f.face = k.x < f.x ? -1 : 1
            f.span = k.span
            f.flip = rnd(s) < castOf(s, f.id).traits.playful * 0.45
            f.since = s.t
            f.leap = true
            f.ladder = false
        }
        k.t += dt
        const p = Math.min(1, k.t / k.span)
        f.x = k.x0 + (k.x - k.x0) * p
        f.y = k.y0 + (k.y - k.y0) * p + Math.sin(p * Math.PI) * 0.9
        f.pose = "leap"
        if (p === 1) {
            f.x = k.x
            f.y = k.y
            f.leap = false
            f.plan.shift()
            if (k.off !== undefined) {
                f.needs.fun = 1
                f.plan.unshift({ do: "land", left: 0.35 })
                const j = place.projects.find(b => b.id === k.off)
                if (j !== undefined && j.state === "done" && rnd(s) < 0.08)
                    topple(s, f.place, j, Math.max(2, j.cells.reduce((m, c) => Math.max(m, c.y), 0) - 1), nameOf(s, f.id) + " landed a bit too hard")
            }
        }
    } else if (k.do === "settle") {
        const w = windowsAt(s, f.place).find(o => o.id === k.id)
        if (w === undefined || f.x < w.x0 || f.x > w.x1) {
            drop(s, f)
            return
        }
        settle(f, w, Math.abs(f.y - w.y1) < 0.2 ? "top" : Math.abs(f.y - w.y0) < 0.2 ? "bottom" : "perch")
        f.put = false
        f.plan.shift()
    } else if (k.do === "stroll") {
        const w = f.on === null ? undefined : windowsAt(s, f.place).find(o => o.id === f.on.id)
        if (w === undefined) {
            f.plan = []
            return
        }
        const there = toward(s, f, clamp(k.x, w.x0 + 0.3, w.x1 - 0.3), pace, dt, "walk")
        f.on.dx = f.x - w.x0
        if (there)
            f.plan.shift()
    } else if (k.do === "ride") {
        const you = ctx.pointer
        if (!you || you.place !== f.place || k.t === undefined && (Math.abs(you.x - f.x) > 3 || you.y > 7)) {
            if (k.t === undefined)
                f.plan = [{ do: "wave", left: 2 }]
            else
                drop(s, f)
            return
        }
        if (k.t === undefined)
            k.t = 0
        k.t += dt
        const pull = Math.min(1, dt * 9)
        f.leap = true
        f.vx = clamp((you.x - f.x) / dt * pull, -25, 25)
        f.x = clamp(f.x + (you.x - f.x) * pull, 0.5, place.cols - 0.5)
        f.y = Math.max(0, f.y + (you.y - 3.4 - f.y) * pull)
        setPose(s, f, "hang")
        if (k.t > k.left || Math.abs(f.vx) >= 25) {
            f.leap = false
            f.air = true
            f.vy = 3
            f.plan = []
            f.needs.fun = 1
            f.you = Math.min(1, f.you + 0.08)
        }
    } else if (k.do === "spar") {
        const you = ctx.pointer
        if (k.t === undefined)
            k.t = 0
        k.t += dt
        k.left -= dt
        if (f.on === null && you && you.place === f.place && Math.abs(you.x - f.x) > 1.4 && Math.abs(you.x - f.x) < 12)
            toward(s, f, clamp(you.x + (you.x < f.x ? 1.2 : -1.2), 0.5, place.cols - 0.5), pace * 2, dt, "run")
        else {
            if (you && you.place === f.place && Math.abs(you.x - f.x) > 0.2)
                f.face = you.x < f.x ? -1 : 1
            setPose(s, f, "punch")
        }
        if (k.left <= 0)
            f.plan.shift()
    } else if (k.do === "steady") {
        k.left -= dt
        if (k.left <= 0 || !o.ladder || Math.abs(o.x - f.x) > 1.2) {
            if (k.left < 17) {
                bond(o, f.id, 0.06)
                bond(f, o.id, 0.04)
            }
            f.plan.shift()
        } else {
            f.face = o.x < f.x ? -1 : 1
            setPose(s, f, "steady")
        }
    } else if (k.do === "climb") {
        const d = k.y - f.y
        if (Math.abs(d) <= 2.4 * dt) {
            f.y = k.y
            f.ladder = k.y > 0 && floorAt(place, f.x, f.y) !== k.y
            f.plan.shift()
        } else {
            f.y += Math.sign(d) * 2.4 * dt
            f.ladder = true
            setPose(s, f, "climb")
        }
    } else if (k.do === "meet") {
        k.left -= dt
        const at = clamp(o.x + (f.x < o.x ? -1.3 : 1.3), 0.5, place.cols - 0.5)
        if (toward(s, f, at, k.run ? pace * 1.9 : pace * 1.25, dt, k.run ? "run" : "walk") || Math.abs(o.x - f.x) < 1.5) {
            f.plan.shift()
            f.face = o.x < f.x ? -1 : 1
            const next = f.plan[0]
            if (next !== undefined && next.who === o.id) {
                o.face = -f.face
                o.plan = next.do === "race" ? [{ do: "go", x: next.x, run: true }, { do: "cheer", left: 2 }] : next.do === "tag" ? [{ do: "go", x: clamp(o.x + (o.x < place.cols / 2 ? 1 : -1) * between(s, 8, 18), 1, place.cols - 1), run: true }] : [{ do: "talk", left: next.left + 1 }]
            }
        } else if (k.left <= 0)
            f.plan = []
    } else if (k.do === "tag") {
        k.left -= dt
        toward(s, f, o.x, pace * 2.2, dt, "run")
        if (Math.abs(o.x - f.x) < 0.8 || k.left <= 0) {
            const caught = k.left > 0
            f.needs.fun = o.needs.fun = 1
            bond(f, o.id, 0.05)
            bond(o, f.id, 0.05)
            f.plan = [{ do: caught ? "cheer" : "sit", left: 3 }]
            if (caught)
                o.plan = [{ do: rnd(s) < 0.5 ? "giggle" : "sulk", left: 2 }]
        }
    } else if (k.do === "race") {
        if (toward(s, f, k.x, pace * 2, dt, "run")) {
            const won = Math.abs(o.x - k.x) > 0.2
            f.needs.fun = o.needs.fun = 1
            ;(won ? f : o).deeds.races++
            tell(s, nameOf(s, won ? f.id : o.id) + " beat " + nameOf(s, won ? o.id : f.id) + " in a race")
            f.plan = [{ do: won ? "cheer" : "sulk", left: 3 }]
        }
    } else if (k.do === "travel") {
        if (has(s.places, k.to)) {
            const a = s.map === undefined ? undefined : s.map[f.place]
            const b = s.map === undefined ? undefined : s.map[k.to]
            const level = a !== undefined && b !== undefined && Math.abs(a.y + a.ground - b.y - b.ground) < a.cell && Math.abs(k.right ? a.x + a.w - b.x : b.x + b.w - a.x) < 4
            const past = level ? 0 : 1.2
            if (k.right ? f.x < place.cols + past : f.x > -past) {
                f.face = k.right ? 1 : -1
                f.x += f.face * pace * dt
                setPose(s, f, "walk")
                return
            }
            f.place = k.to
            f.x = k.right ? -past : s.places[k.to].cols + past
            tell(s, nameOf(s, f.id) + " set off to explore another screen")
        }
        f.plan = [{ do: "go", x: clamp(f.x + (k.right ? 8 : -8), 1, s.places[f.place].cols - 1) }, { do: "look", left: 3 }]
    } else if (has(POSES, k.do)) {
        setPose(s, f, POSES[k.do])
        if (k.do === "sleep")
            emote(s, f, "sleep", 1)
        const held = k.do === "lay" && helped(s, f)
        if (k.do === "lay" && f.y >= 3 && !held && rnd(s) < dt * 0.012) {
            f.air = true
            f.ladder = false
            f.plan = []
            emote(s, f, "alarm", 2)
            tell(s, nameOf(s, f.id) + " slipped off the ladder with nobody holding it")
            return
        }
        k.left -= held ? dt * 1.8 : dt
        if (k.left <= 0) {
            f.plan.shift()
            finish(s, f, k)
        }
    } else
        f.plan = []
}

export function setMap(s, map) {
    s.map = map
}

export function locate(s, gx, gy, fallback) {
    const map = s.map || {}
    const inside = n => map[n] !== undefined && gx >= map[n].x && gx < map[n].x + map[n].w && gy >= map[n].y && gy < map[n].y + map[n].h
    const place = inside(fallback) ? fallback : s.order.find(inside) || fallback
    const m = map[place]
    return m === undefined ? null : { place: place, x: (gx - m.x) / m.cell, y: (m.y + m.ground - gy) / m.cell }
}

function cross(s, f) {
    const m = s.map === undefined ? undefined : s.map[f.place]
    if (m === undefined)
        return false
    const gx = m.x + f.x * m.cell
    const gy = m.y + m.ground - f.y * m.cell
    let at = locate(s, gx, gy, f.place)
    if (at.place === f.place) {
        const right = gx >= m.x + m.w
        if (!right && gx >= m.x)
            return false
        const beside = s.order.filter(n => n !== f.place && s.map[n] !== undefined && Math.abs(right ? s.map[n].x - m.x - m.w : s.map[n].x + s.map[n].w - m.x) < 40)
        const gap = n => Math.max(0, s.map[n].y - gy, gy - s.map[n].y - s.map[n].h)
        const to = beside.sort((a, b) => gap(a) - gap(b))[0]
        if (to === undefined)
            return false
        const o = s.map[to]
        at = { place: to, x: (gx - o.x) / o.cell, y: (o.y + o.ground - gy) / o.cell }
    }
    const under = at.y < 0
    f.place = at.place
    f.x = clamp(at.x, 0.5, s.places[at.place].cols - 0.5)
    f.y = under ? 0 : at.y
    if (under)
        f.vy = Math.max(f.vy, 9)
    f.floor = 0
    f.skip = ""
    if (f.tossed && !f.flown) {
        f.flown = true
        f.deeds.flights++
        tell(s, nameOf(s, f.id) + " flew all the way to another screen")
        if (f.deeds.flights === 1)
            chronicle(s, nameOf(s, f.id) + " crossed the gap between two skies by air, thanks to the Hand")
    }
    return true
}

function fall(s, f, dt) {
    const place = s.places[f.place]
    f.vy -= GRAVITY * dt
    f.vx *= Math.exp(-0.35 * dt)
    f.x += f.vx * dt
    if (cross(s, f))
        return
    if (f.x < 0 || f.x > place.cols) {
        f.x = clamp(f.x, 0.5, place.cols - 0.5)
        f.vx *= -0.25
    }
    let ground = floorAt(place, f.x, f.y)
    let onto = null
    for (const l of ledges(s, f.place))
        if (f.vy <= 0 && l.id !== f.skip && f.x > l.x0 && f.x < l.x1 && l.y <= f.y + 0.001 && l.y > ground) {
            ground = l.y
            onto = l
        }
    f.floor = ground
    f.y += f.vy * dt
    setPose(s, f, "fall")
    if (f.y > ground)
        return
    const rough = f.tossed || f.vy < -22
    f.y = ground
    if (rough && f.vy < -9 && f.hops < 2) {
        f.hops++
        f.tossed = true
        f.vy *= -0.32
        f.vx *= 0.65
        return
    }
    const slide = rough ? Math.abs(f.vx) : 0
    f.vx = rough ? f.vx * 0.7 : 0
    f.vy = 0
    f.air = f.tossed = f.flown = false
    f.hops = 0
    f.skip = ""
    if (onto !== null)
        settle(f, onto.w, onto.edge)
    else
        f.put = false
    f.plan = [{ do: "land", left: 0.45 }, { do: "look", left: 0.8 }]
    if (rough)
        f.deeds.falls++
    if (f.hp <= 0) {
        f.plan = [{ do: "out", left: 4 }, { do: "rise", left: 0.9 }, { do: "peace", left: 2 }]
        emote(s, f, "dizzy", 4)
    } else if (f.brawl)
        f.plan = [{ do: "down", left: 0.7 }, { do: "rise", left: 0.6 }, { do: "spar", left: 3 }, { do: "peace", left: 2 }]
    else if (rough) {
        const t = castOf(s, f.id).traits
        emote(s, f, "dizzy", 3)
        f.plan = [{ do: "down", left: 0.9 + Math.min(1, slide / 20) }, { do: "rise", left: 0.9 }, { do: t.playful > 0.55 ? "cheer" : t.grumpy > 0.5 ? "sulk" : "look", left: 2.2 }]
    }
}

export function step(s, dt, ctx) {
    s.t += dt
    if (s.falls !== undefined)
        s.falls = s.falls.filter(b => s.t - b.t < 2.5)
    for (const name of s.order)
        for (const n of s.places[name].nodes)
            if (n.left < 5) {
                n.grow += dt
                if (n.grow > 45) {
                    n.grow = 0
                    n.left++
                }
            }
    for (const f of s.folk) {
        const n = f.needs
        n.energy = clamp(n.energy - dt / (1500 + castOf(s, f.id).traits.playful * 900 + s.folk.indexOf(f) * 170), 0, 1)
        n.food = clamp(n.food - dt / 600, 0, 1)
        n.fun = clamp(n.fun - dt / 260, 0, 1)
        n.company = clamp(n.company - dt / 300, 0, 1)
        f.mood += (n.energy * 0.3 + n.food * 0.3 + n.fun * 0.2 + n.company * 0.2 - f.mood) * dt / 60
        if (f.on !== null)
            f.on.since += dt
        f.hp = Math.min(5, f.hp + dt / 4)
        const you = ctx.pointer
        if (you && you.place === f.place && !f.held && !f.leap && Math.abs(you.x - f.x) < 6 && you.y > f.y - 0.5 && you.y < f.y + 4) {
            const side = you.x < f.x ? -1 : 1
            if (f.side !== 0 && side !== f.side && you.speed > 25) {
                f.swings = f.swings.filter(t => s.t - t < 1.6).concat([s.t])
                if (f.swings.length >= 3) {
                    f.swings = []
                    hit(s, f.id, side)
                }
            }
            f.side = side
        } else
            f.side = 0
        if (you && you.back === true && !dozing(f) && !f.held && !f.air && !f.leap && !f.ladder && rnd(s) < 0.6) {
            f.plan = [{ do: "cheer", left: 1.5 }, { do: "wave", left: 2 }]
        } else if (you && you.speed > 70 && you.place === f.place && s.t - f.scared > 15 && !f.held && !f.air && !f.leap && !f.ladder && Math.abs(you.x - f.x) < 2.5 && Math.abs(you.y - f.y - 1.5) < 3) {
            f.scared = s.t
            emote(s, f, "alarm", 1.5)
            f.plan = [{ do: "trip", left: 1.5 }]
        }
        if (f.emote !== "" && s.t > f.emoteUntil)
            f.emote = ""
        if (!f.air && !f.held)
            f.floor = f.y
        if (f.held)
            setPose(s, f, "held")
        else if (f.air)
            fall(s, f, dt)
        else if (!f.ladder && !f.leap && f.on === null && f.y > floorAt(s.places[f.place], f.x, f.y))
            drop(s, f)
        else if (f.plan.length === 0)
            think(s, f, ctx)
        else
            perform(s, f, dt, ctx)
    }
}

export function grab(s, id) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined)
        return
    f.held = true
    f.air = f.ladder = f.leap = false
    f.on = null
    f.plan = []
    emote(s, f, "alarm", 2)
}

export function carry(s, id, x, y, place) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined || !f.held)
        return
    if (place !== undefined && has(s.places, place))
        f.place = place
    f.floor = 0
    f.x = clamp(x, 0.5, s.places[f.place].cols - 0.5)
    f.y = clamp(y, 0, highOf(s, f.place))
}

export function release(s, id, vx, vy) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined || !f.held)
        return
    f.held = false
    f.skip = ""
    const w = windowUnder(s, f)
    if (w !== undefined && Math.abs(vx) + Math.abs(vy) < 3) {
        settle(f, w, "perch")
        f.vx = f.vy = 0
        f.put = true
        f.you = Math.min(1, f.you + 0.03)
        f.plan = [{ do: "land", left: 0.35 }, { do: "sit", left: 5 }]
        return
    }
    f.air = true
    f.put = true
    f.vx = clamp(vx, -50, 50)
    f.vy = clamp(vy, -45, 30)
    f.tossed = Math.abs(vx) + Math.abs(vy) > 6
    f.hops = 0
    remember(s, f, "was thrown", "you")
}

export function poke(s, id) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined || f.held || f.air || f.leap)
        return
    const pokes = f.memory.filter(m => m.what === "was poked" && s.t - m.t < 30).length
    const cross = pokes >= 4
    remember(s, f, "was poked", "you")
    emote(s, f, cross ? "storm" : "heart")
    if (!cross)
        f.you = Math.min(1, f.you + 0.03)
    if (f.on !== null)
        f.plan = [{ do: cross ? "sulk" : "wave", left: 2 }]
    else if (!f.ladder && f.y === 0)
        f.plan = cross ? [{ do: "go", x: clamp(f.x + (f.x < s.places[f.place].cols / 2 ? 10 : -10), 1, s.places[f.place].cols - 1), run: true }, { do: "sulk", left: 3 }] : [{ do: "wave", left: 2 }]
}

export function hit(s, id, dir) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined || f.held || f.leap)
        return
    f.hp -= 1
    f.on = null
    f.skip = ""
    f.ladder = false
    f.air = true
    f.plan = []
    f.brawl = true
    f.tossed = true
    f.hops = 0
    f.face = dir < 0 ? 1 : -1
    f.vx = (dir < 0 ? -1 : 1) * between(s, 5, 9)
    f.vy = between(s, 7, 11)
    f.you = Math.max(FOND, f.you - 0.01)
    remember(s, f, "had a scuffle", "you")
    emote(s, f, "bonk", 0.8)
    if (f.hp <= 0 && f.hp > -1) {
        tell(s, "You knocked " + nameOf(s, f.id) + " out in a play fight")
        chronicle(s, nameOf(s, f.id) + " fought the Hand and slept it off")
    }
    const pal = s.folk.find(o => o !== f && o.place === f.place && free(o) && Math.abs(o.x - f.x) < 8 && (f.bonds[o.id] || 0) >= 0.5)
    if (pal !== undefined && rnd(s) < 0.4)
        pal.plan = [{ do: "spar", left: 2.5 }, { do: "peace", left: 1.5 }]
}

export function pet(s, id) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined || f.held || f.air || f.leap || f.ladder)
        return
    f.you = Math.min(1, f.you + 0.05)
    f.mood = Math.min(1, f.mood + 0.1)
    f.needs.company = 1
    remember(s, f, "was petted", "you")
    emote(s, f, "heart", 3)
    f.plan = [{ do: "petted", left: 2 }]
}

export function feed(s, id) {
    const f = s.folk.find(o => o.id === id)
    if (f === undefined || f.held || f.air || f.leap || f.ladder)
        return
    f.you = Math.min(1, f.you + 0.05)
    f.needs.food = 1
    remember(s, f, "was fed", "you")
    emote(s, f, "heart", 3)
    f.plan = [{ do: "treat", left: 2.5 }]
}

const DOING = { tale: "telling an old tale", hear: "listening to a tale", sleep: "having a nap", eat: "eating berries", wander: "out for a walk", sit: "taking a break", dance: "dancing", search: "looking for trinkets", build: "building", gather: "gathering materials", empty: "sorting their bag", propose: "planning something new", retire: "making room for something new", clear: "clearing old blocks", climb: "enjoying the view", prank: "up to something", chat: "chatting", tag: "playing tag", race: "racing", gift: "giving a present", travel: "travelling", visit: "visiting you", ride: "swinging from your pointer", bring: "bringing you something", perch: "sitting on a window", peek: "peeking into a window", knock: "knocking on a window", greet: "saying hello", stroll: "walking along a window", leave: "climbing down", supply: "bringing materials to a friend", steady: "holding the ladder", revenge: "getting even", chase: "running over the rooftops" }

export function summary(s) {
    return {
        yours: s.yours || [],
        folk: s.folk.map(f => ({ id: f.id, name: nameOf(s, f.id), screen: f.place, x: Math.round(f.x * 10) / 10, y: Math.round(f.y * 10) / 10, pose: f.pose, doing: DOING[f.goal] || "settling in", mood: Math.round(f.mood * 100) / 100, likesYou: Math.round(f.you * 100) / 100, on: f.on === null ? "" : f.on.edge, bag: f.bag, curio: f.curio, deeds: f.deeds, friends: Object.keys(f.bonds).filter(id => f.bonds[id] >= 0.5).map(id => nameOf(s, id)), rivals: Object.keys(f.bonds).filter(id => f.bonds[id] <= -0.3).map(id => nameOf(s, id)) })),
        places: s.order.map(name => ({ screen: name, blocks: Object.keys(s.places[name].blocks).length, projects: s.places[name].projects.map(j => ({ kind: j.kind, owner: nameOf(s, j.owner), state: j.state, left: j.state === "active" ? missing(s.places[name], j).length : 0 })) }))
    }
}
