const LEG = 0.42
const ARM = 0.33
const TRUNK = 0.62
const HEAD = 0.3
const SOLE = 0.06
const TALL = 0.885
const STEP = 1 / 120
const PULL = 17.3
const DEG = Math.PI / 180
const LINKS = [[0, 1, TRUNK], [1, 2, HEAD], [1, 3, ARM], [3, 4, ARM], [1, 5, ARM], [5, 6, ARM], [0, 7, LEG], [7, 8, LEG], [0, 9, LEG], [9, 10, LEG]]
const LIMP = ["held", "hang", "fall", "down", "out", "trip"]
const LYING = ["down", "out", "trip"]
const TONE = { held: 0.0015, hang: 0.0008, fall: 0.012 }
const SPRINGS = {
    hx: [16, 0.8], hy: [21, 0.6], lean: [15, 0.6], nod: [11, 0.45], aL: [15, 0.55], eL: [13, 0.5], aR: [15, 0.55], eR: [13, 0.5],
    lx: [24, 0.9], ly: [24, 0.9], rx: [24, 0.9], ry: [24, 0.9]
}
const FEET = ["lx", "ly", "rx", "ry"]
const GAITS = {
    walk: { reach: 0.62, duty: 0.6, lift: 0.13, hy: 0.845, bob: 0.025, top: 0.3, lean: 4, arm: 26, bend: 16 },
    run: { reach: 0.92, duty: 0.36, lift: 0.36, hy: 0.78, bob: 0.07, top: 0.43, lean: 17, arm: 56, bend: 82 },
    sneak: { reach: 0.5, duty: 0.68, lift: 0.22, hy: 0.6, bob: 0.02, top: 0.34, lean: 30, arm: 12, bend: 74 }
}

export const PLAIN = { bounce: 0.5, slouch: 0, tempo: 1, quirk: 0 }

export function styleOf(who, index) {
    const t = who && who.traits ? who.traits : {}
    const v = k => typeof t[k] === "number" ? t[k] : 0.5
    return { bounce: 0.3 + v("playful") * 0.9, slouch: Math.max(0, v("grumpy") - 0.25), tempo: 0.85 + v("playful") * 0.3, quirk: index * 0.37 }
}

const wave = (t, speed, size) => Math.sin(t * speed) * size
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const ease = p => p * p * (3 - 2 * p)
const wrap = a => a - 360 * Math.round(a / 360)
const part = v => v - Math.floor(v)

function base(o) {
    return Object.assign({ hx: 0, hy: TALL, lean: 0, nod: 0, aL: 8, eL: 14, aR: -8, eR: 14, lx: 0.09, ly: 0, rx: -0.09, ry: 0, spin: 0, tool: false }, o)
}

function footAt(g, phase, style) {
    const p = part(phase)
    if (p < g.duty)
        return [g.reach * (0.5 - p / g.duty), 0]
    const q = (p - g.duty) / (1 - g.duty)
    return [g.reach * (ease(q) - 0.5), g.lift * (0.75 + style.bounce * 0.5) * Math.sin(Math.PI * Math.pow(q, 0.75))]
}

export function gait(name, phase, style) {
    const g = GAITS[name]
    const l = footAt(g, phase, style)
    const r = footAt(g, phase + 0.5, style)
    const swing = Math.cos(part(phase) * 2 * Math.PI)
    const arm = g.arm * (0.6 + style.bounce * 0.7)
    return base({
        hy: g.hy + g.bob * (0.5 + style.bounce) * Math.cos((phase - g.top) * 4 * Math.PI), lean: g.lean + style.slouch * 12, nod: style.slouch * 14 - g.lean * 0.4 + 2 * swing,
        aL: g.lean - arm * swing, eL: g.bend - g.bend * 0.3 * swing, aR: g.lean + arm * swing, eR: g.bend + g.bend * 0.3 * swing,
        lx: l[0], ly: l[1], rx: r[0], ry: r[1]
    })
}

function idle(t, style) {
    const breath = wave(t, 1.9, 1)
    const o = base({ hx: wave(t + style.quirk * 5, 0.5, 0.03), hy: TALL - 0.015 + breath * 0.008, lean: style.slouch * 12, nod: style.slouch * 14 + wave(t + style.quirk * 9, 0.7, 4), aL: 8 + breath * 2, aR: -6 - breath * 2 })
    const n = Math.floor(t / 5)
    const at = t - n * 5
    if (n === 0 || at < 0.6 || at > 3.4)
        return o
    const kind = Math.floor(part(Math.sin((n + 1) * 12.9898 + style.quirk * 78.233) * 43758.5453) * 6)
    if (kind === 0)
        return Object.assign(o, { hy: TALL + 0.01, lean: -9, nod: -16, aL: 168, eL: 8, aR: 158, eR: 14 })
    if (kind === 1)
        return Object.assign(o, { nod: 12, aR: 128, eR: 112 + wave(at, 18, 14) })
    if (kind === 2)
        return Object.assign(o, { nod: at < 2 ? -16 : 18, lean: at < 2 ? -5 : 7 })
    if (kind === 3)
        return Object.assign(o, { hx: -0.05, ly: Math.max(0, wave(at, 13, 0.07)), aL: 52, eL: 95, aR: 48, eR: 100 })
    if (kind === 4)
        return Object.assign(o, { aL: -34, eL: 62, aR: -38, eR: 66, lean: -4 })
    return o
}

export function pose(name, t, style, extra) {
    const s = style || PLAIN
    const x = extra || {}
    const q = s.quirk
    if (GAITS[name] !== undefined)
        return gait(name, x.phase || 0, s)
    if (name === "climb") {
        const k = Math.sin((x.phase || 0) * 2 * Math.PI)
        return base({ hy: 0.8, hx: k * 0.03, lean: 5, nod: -20, aL: 146 + 24 * k, eL: 26 - 22 * k, aR: 146 - 24 * k, eR: 26 + 22 * k, lx: 0.14, ly: 0.12 + 0.13 * k, rx: 0.1, ry: 0.12 - 0.13 * k })
    }
    if (name === "crouch")
        return base({ hy: 0.5, lean: 30, nod: -22, aL: -46, eL: 12, aR: -54, eR: 12, lx: 0.12, rx: -0.12 })
    if (name === "leap") {
        const p = clamp(x.p === undefined ? t * 2 : x.p, 0, 1)
        const tuck = Math.sin(Math.PI * p)
        if (x.flip)
            return base({ spin: 360 * ease(p), lean: 34 * tuck, nod: 24 * tuck, aL: 70, eL: 70 * tuck + 10, aR: 62, eR: 70 * tuck + 10, lx: 0.12, ly: 0.42 * tuck, rx: 0.02, ry: 0.4 * tuck })
        return base({ lean: 14 - 20 * p, nod: -10 + 18 * p, aL: 130 - 70 * p, eL: 20, aR: -70 + 130 * p, eR: 26, lx: 0.3 + 0.08 * p, ly: 0.32 * tuck, rx: -0.48 + 0.6 * p, ry: 0.2 * tuck + 0.12 * (1 - p) })
    }
    if (name === "land") {
        const k = Math.exp(-t * 6)
        return base({ hy: TALL - 0.46 * k, lean: 32 * k, nod: -16 * k, aL: 8 - 50 * k, eL: 14, aR: -8 - 50 * k, eR: 14, lx: 0.09 + 0.08 * k, rx: -0.09 - 0.08 * k })
    }
    if (name === "rise") {
        if (t < 0.28)
            return base({ hy: 0.32, lean: 46, nod: 8, aL: 62, eL: 4, aR: 40, eR: 10, lx: 0.24, rx: -0.42 })
        if (t < 0.55)
            return base({ hy: 0.52, lean: 34, nod: 10, aL: 40, eL: 30, aR: 58, eR: 20, lx: 0.18, rx: -0.2 })
        return base({ lean: 4, nod: 12 + wave(t, 24, 7), aL: 34, eL: 66 + wave(t, 26, 16), aR: 20, eR: 60 - wave(t, 26, 16) })
    }
    if (name === "skid") {
        const k = Math.exp(-t * 3)
        return base({ hx: -0.1, hy: 0.64, lean: -26 * k, nod: 14 * k, aL: 84 * k, eL: 20, aR: -60 * k + wave(t, 22, 12) * k, eR: 30, lx: 0.4, rx: 0.12 })
    }
    if (name === "sleep")
        return base({ hx: -0.1, hy: 0.1 + wave(t, 1.5, 0.008), lean: -74 + wave(t, 1.5, 1.6), nod: -8, aL: 34, eL: 74 + wave(t, 1.5, 4), aR: 22, eR: 96, lx: 0.4, rx: 0.62 })
    if (name === "sit" || name === "sulk") {
        const low = name === "sulk"
        if (x.ledge)
            return base({ hy: 0.06, lean: low ? 24 : -5, nod: low ? 30 : wave(t + q, 0.8, 9), aL: low ? 30 : -16, eL: 8, aR: low ? 26 : -26, eR: 8, lx: 0.42 + wave(t + q, 2.4, low ? 0.01 : 0.1), ly: -0.36, rx: 0.4 + wave(t + q + 0.7, 2.4, low ? 0.01 : 0.1), ry: -0.36 })
        return low ? base({ hy: 0.08, lean: 24, nod: 34 + wave(t, 1.3, 3), aL: 74, eL: 44, aR: 70, eR: 48, lx: 0.36, rx: 0.3 }) : base({ hy: 0.08, lean: -17, nod: 8 + wave(t + q, 0.8, 9), aL: -34, eL: 4, aR: -44, eR: 4, lx: 0.4, ly: Math.max(0, wave(t + q, 5, 0.04)), rx: 0.66 })
    }
    if (name === "held")
        return base({ lean: wave(t, 3, 6), aL: 62 + wave(t, 7, 40), eL: 40, aR: -50 + wave(t, 6, 40), eR: 40, lx: 0.16 + wave(t, 8, 0.24), ly: 0.12, rx: -0.12 - wave(t, 8, 0.24), ry: 0.1 })
    if (name === "hang")
        return base({ aL: 172, eL: 0, aR: 184, eR: 0, lx: 0.1 + wave(t, 4, 0.2), ly: 0.04, rx: -0.06 + wave(t + 0.4, 4, 0.2), ry: 0.08 })
    if (name === "fall")
        return base({ lean: 6, nod: 14, aL: 116 + wave(t, 13, 30), eL: 24, aR: -104 + wave(t + 0.2, 12, 30), eR: 24, lx: 0.24 + wave(t, 9, 0.12), ly: 0.14, rx: -0.2 - wave(t, 9, 0.12), ry: 0.12 })
    if (name === "punch") {
        const beat = t * 1.9 * s.tempo
        const n = Math.floor(beat + q) % 4
        const c = part(beat + q)
        const hit = c < 0.18 ? c / 0.18 : Math.max(0, 1 - (c - 0.18) / 0.4)
        const o = base({ hy: 0.74 + Math.abs(wave(t, 8, 0.05)), lean: 10, nod: -8, aL: 62, eL: 104, aR: 44, eR: 118, lx: 0.24, rx: -0.24 })
        if (n === 3)
            return Object.assign(o, { lean: 10 - 34 * hit, lx: 0.24 + 0.5 * hit, ly: 0.8 * hit, aL: 62 - 50 * hit, aR: 44 - 60 * hit, eR: 60 })
        const arm = n === 1 ? "R" : "L"
        o["a" + arm] += (104 - o["a" + arm]) * hit
        o["e" + arm] *= 1 - hit
        o.lean += 14 * hit
        o.hx = 0.1 * hit
        return o
    }
    if (name === "gather") {
        const c = part(t * 1.25 * s.tempo)
        const up = c < 0.55 ? ease(c / 0.55) : c < 0.68 ? 1 - (c - 0.55) / 0.13 : 0
        return base({ hx: 0.05 - 0.1 * up, hy: 0.62 + 0.18 * up, lean: 40 - 46 * up, nod: -6, aL: 74 + 80 * up, eL: 14 + 26 * up, aR: 66 + 88 * up, eR: 12 + 34 * up, lx: 0.24, rx: -0.24, tool: true })
    }
    if (name === "lay") {
        const c = part(t * 1.6)
        return base({ hy: TALL - 0.06 * Math.sin(Math.PI * c), lean: 10 + 8 * Math.sin(Math.PI * c), nod: 6, aL: 84, eL: 26 - 20 * Math.sin(Math.PI * c), aR: 90, eR: 26 - 20 * Math.sin(Math.PI * c), lx: 0.15, rx: -0.12 })
    }
    if (name === "cheer") {
        const c = part(t * 1.8 * s.tempo + q)
        const up = c > 0.3 ? Math.sin(Math.PI * (c - 0.3) / 0.7) : 0
        const dip = c < 0.3 ? Math.sin(Math.PI * c / 0.3) : 0
        const hop = up * (0.16 + s.bounce * 0.2)
        return base({ hy: TALL - 0.18 * dip + hop, lean: 12 * dip - 4 * up, nod: -14 * up, aL: 90 + 78 * up, eL: 50 - 40 * up, aR: 96 + 86 * up, eR: 50 - 40 * up, lx: 0.12 + 0.1 * up, ly: hop, rx: -0.12 - 0.12 * up, ry: hop + 0.08 * up })
    }
    if (name === "laugh")
        return base({ hy: 0.76 + Math.abs(wave(t, 11, 0.025)), lean: 26 + wave(t, 11, 5), nod: 14 + wave(t, 11, 7), aL: 62, eL: 98, aR: 52, eR: 102, lx: 0.12, rx: -0.1 })
    if (name === "dance") {
        const b = t * 4.6 * s.tempo + q
        const k = Math.sin(b)
        const style4 = Math.floor(q * 10 + Math.floor(t / 3.4)) % 3
        if (style4 === 0)
            return base({ hx: 0.08 * k, hy: 0.76 + 0.05 * Math.cos(b * 2), lean: 9 * k, nod: -10 * k, aL: 120 + 46 * k, eL: 40, aR: 120 - 46 * k, eR: 40, lx: 0.16, ly: Math.max(0, k) * 0.12, rx: -0.16, ry: Math.max(0, -k) * 0.12 })
        if (style4 === 1)
            return base({ hy: 0.72 + 0.07 * Math.cos(b * 2), lean: -8, nod: 12 * Math.cos(b * 2), aL: 60 + 34 * k, eL: 90, aR: 60 - 34 * k, eR: 90, lx: 0.2 + 0.2 * Math.max(0, k), ly: 0.2 * Math.max(0, k), rx: -0.12 + 0.3 * Math.max(0, -k), ry: 0.2 * Math.max(0, -k) })
        return base({ hx: 0.12 * k, hy: 0.7 + 0.04 * Math.cos(b * 2), lean: 16 * k, nod: -14 * k, aL: k > 0 ? 160 : -30, eL: 6, aR: k > 0 ? -30 : 160, eR: 6, lx: 0.26, rx: -0.26 })
    }
    if (name === "talk")
        return base({ hx: wave(t + q, 1.1, 0.03), lean: 3 + wave(t + q, 1.7, 5), nod: wave(t + q, 3.1, 8), aL: 24 + wave(t + q, 2.3, 18), eL: 62 + wave(t, 4.7, 24), aR: 42 + wave(t + q, 2.9, 30), eR: 58 + wave(t + q, 5.3, 26) })
    if (name === "wave")
        return base({ hx: 0.03, lean: -5, nod: -8, aR: 152, eR: 16 + wave(t, 11, 30), ly: 0 })
    if (name === "eat") {
        const c = part(t * 1.3)
        return base({ lean: 5, nod: 8 + (c > 0.5 ? wave(t, 22, 5) : 0), aR: 58, eR: c < 0.5 ? 60 + 76 * ease(c * 2) : 136, aL: 36, eL: 82 })
    }
    if (name === "search")
        return base({ hx: -0.05, hy: 0.58 + wave(t, 2, 0.03), lean: 44, nod: wave(t, 2.2, 20), aL: 56 + wave(t, 6, 16), eL: 14, aR: 74 - wave(t, 6, 16), eR: 14, lx: 0.22, rx: -0.24 })
    if (name === "look")
        return base({ hx: 0.04, hy: TALL, lean: 7, nod: wave(t + q, 1.3, 13), aR: 116, eR: 78 })
    if (name === "offer")
        return base({ lean: 9, nod: 4 + wave(t, 5, 4), aL: 84, eL: 8, aR: 88, eR: 8 })
    if (name === "steady")
        return base({ hy: 0.76, lean: 12, nod: -30 + wave(t, 1.6, 5), aL: 104, eL: 14 + wave(t, 3, 4), aR: 88, eR: 12, lx: 0.2, rx: -0.3 })
    if (name === "point")
        return base({ lean: 13, nod: wave(t, 14, 4), aR: 98 + wave(t, 16, 5), eR: 0, aL: 40, eL: 100, lx: 0.2, rx: -0.2 })
    if (name === "knock")
        return base({ lean: 11, nod: 2, aR: 96, eR: 34 + Math.max(0, wave(t, 13, 46)), aL: 30, eL: 30, lx: 0.12 })
    if (name === "peek")
        return base({ hx: -0.1, hy: 0.46, lean: 62, nod: 4 + wave(t, 1.8, 14), aL: 66, eL: 8, aR: 78, eR: 6, lx: 0.12, rx: -0.3 })
    if (name === "petted")
        return base({ hy: 0.78 + Math.abs(wave(t, 5, 0.03)), lean: wave(t, 2.6, 8), nod: 12 + wave(t, 2.6, 12), aL: 38, eL: 74, aR: 30, eR: 78 })
    return idle(t, s)
}

function knee(hx, hy, fx, fy) {
    const dx = fx - hx
    const dy = hy - fy
    const d = clamp(Math.hypot(dx, dy), 0.08, LEG * 2 - 0.004)
    const toward = Math.atan2(dx, dy)
    const bend = Math.acos(d / 2 / LEG)
    const kx = hx + Math.sin(toward + bend) * LEG
    const ky = hy - Math.cos(toward + bend) * LEG
    return [kx, ky, kx + Math.sin(toward - bend) * LEG, ky - Math.cos(toward - bend) * LEG]
}

function joints(c) {
    const lean = c.lean * DEG
    const nx = c.hx + Math.sin(lean) * TRUNK
    const ny = c.hy + Math.cos(lean) * TRUNK
    const up = (c.lean + c.nod) * DEG
    const out = [[c.hx, c.hy], [nx, ny], [nx + Math.sin(up) * HEAD, ny + Math.cos(up) * HEAD]]
    for (const side of ["L", "R"]) {
        const a = (c["a" + side] - c.lean) * DEG
        const b = a + c["e" + side] * DEG
        const ex = nx + Math.sin(a) * ARM
        const ey = ny - Math.cos(a) * ARM
        out.push([ex, ey], [ex + Math.sin(b) * ARM, ey - Math.cos(b) * ARM])
    }
    for (const side of ["l", "r"]) {
        const k = knee(c.hx, c.hy, c[side + "x"], c[side + "y"] + SOLE)
        out.push([k[0], k[1]], [k[2], k[3]])
    }
    if (c.spin !== 0) {
        const s = Math.sin(c.spin * DEG)
        const o = Math.cos(c.spin * DEG)
        for (const p of out) {
            const x = p[0] - c.hx
            const y = p[1] - c.hy
            p[0] = c.hx + x * o + y * s
            p[1] = c.hy + y * o - x * s
        }
    }
    return out
}

export function createRig(x, y, u, face) {
    const c = base({})
    const v = {}
    for (const k of Object.keys(SPRINGS))
        v[k] = 0
    const r = { x: x, y: y, u: u, c: c, v: v, turn: face, face: face, limp: false, mode: "stand", phase: 0, owed: 0, vx: 0, tilt: 0, tool: false, q: [], old: [] }
    draw(r)
    return r
}

function draw(r) {
    r.q = joints(r.c).map(p => [r.x + p[0] * r.turn * r.u, r.y - p[1] * r.u])
}

function seize(r) {
    const at = r.q.map(p => [(p[0] - r.x) * r.face / r.u, (r.y - p[1]) / r.u])
    const c = r.c
    const down = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]) / DEG
    c.hx = at[0][0]
    c.hy = at[0][1]
    c.lean = Math.atan2(at[1][0] - at[0][0], at[1][1] - at[0][1]) / DEG
    c.nod = wrap(Math.atan2(at[2][0] - at[1][0], at[2][1] - at[1][1]) / DEG - c.lean)
    const l = down(at[1], at[3])
    const m = down(at[1], at[5])
    c.aL = wrap(l + c.lean)
    c.eL = wrap(down(at[3], at[4]) - l)
    c.aR = wrap(m + c.lean)
    c.eR = wrap(down(at[5], at[6]) - m)
    c.lx = at[8][0]
    c.ly = at[8][1] - SOLE
    c.rx = at[10][0]
    c.ry = at[10][1] - SOLE
    c.spin = 0
    for (const k of Object.keys(r.v))
        r.v[k] = 0
    r.turn = r.face
}

function loosen(r, turning) {
    r.old = r.q.map(p => [p[0] + turning * (p[1] - r.q[0][1]) * STEP, p[1] - turning * (p[0] - r.q[0][0]) * STEP])
}

function animate(r, i, x, y) {
    const speed = (x - r.x) / r.u / STEP
    r.vx += (speed - r.vx) * 0.12
    const push = (speed - r.vx) * i.face
    r.tilt += (clamp(push * 5, -16, 16) - r.tilt) * 0.06
    const moving = GAITS[i.mode]
    if (moving !== undefined)
        r.phase += Math.abs(x - r.x) / r.u * moving.duty / moving.reach
    else if (i.mode === "climb")
        r.phase += Math.abs(y - r.y) / r.u / 0.62
    r.x = x
    r.y = y
    r.face = i.face
    r.turn = clamp(r.turn + Math.sign(i.face - r.turn) * Math.min(Math.abs(i.face - r.turn), STEP * 13), -1, 1)
    const want = pose(i.mode, i.t, i.style, { phase: r.phase, p: i.p, flip: i.flip, ledge: i.ledge })
    want.lean += r.tilt
    want.nod += i.gaze - r.tilt * 0.6
    const planted = moving !== undefined || i.mode === "climb"
    for (const k of Object.keys(SPRINGS)) {
        const foot = FEET.includes(k)
        const w = planted && foot ? 58 : SPRINGS[k][0] * (i.mode === "punch" || i.mode === "leap" || i.mode === "gather" ? 1.8 : 1)
        const z = planted && foot ? 1 : SPRINGS[k][1]
        r.v[k] += (w * w * (want[k] - r.c[k]) - 2 * z * w * r.v[k]) * STEP
        r.c[k] += r.v[k] * STEP
    }
    r.c.spin = want.spin
    r.tool = want.tool
    if (!i.ledge) {
        r.c.ly = Math.max(0, r.c.ly)
        r.c.ry = Math.max(0, r.c.ry)
        r.c.hy = Math.max(SOLE, r.c.hy)
    }
}

function swing(r, i, x, y) {
    const u = r.u
    const q = r.q
    const lying = LYING.includes(i.mode)
    const keep = i.mode === "fall" ? 0.999 : lying ? 0.985 : 0.99
    r.x = x
    r.y = y
    r.face = i.face
    r.tool = false
    for (let n = 0; n < q.length; n++) {
        const most = (lying ? 9 : 45) * u * STEP
        const vx = clamp((q[n][0] - r.old[n][0]) * keep, -most, most)
        const vy = clamp((q[n][1] - r.old[n][1]) * keep, lying ? -1.6 * u * STEP : -most, most)
        r.old[n] = [q[n][0], q[n][1]]
        q[n][0] += vx
        q[n][1] += vy + PULL * u * STEP * STEP
    }
    const tone = i.mode === "fall" && i.tossed ? 0.0007 : TONE[i.mode] || 0
    if (tone > 0) {
        const want = joints(pose(i.mode, i.t, i.style, {}))
        for (let n = 1; n < q.length; n++) {
            const dx = (q[0][0] + (want[n][0] - want[0][0]) * i.face * u - q[n][0]) * tone
            const dy = (q[0][1] - (want[n][1] - want[0][1]) * u - q[n][1]) * tone
            q[n][0] += dx
            q[n][1] += dy
        }
    }
    if (lying && i.floor - q[1][1] > 0.35 * u) {
        const over = (Math.sign(q[1][0] - q[0][0]) || i.face) * 14 * u * STEP * STEP
        q[1][0] += over
        q[2][0] += over
    }
    if (i.mode === "held" || i.mode === "hang") {
        const by = i.mode === "held" ? q[1] : q[4]
        const dx = x - by[0]
        const dy = y - (i.mode === "held" ? 1.5 : 2.2) * u - by[1]
        const far = Math.hypot(dx, dy)
        if (far > 0.12 * u)
            shift(r, dx * (1 - 0.12 * u / far), dy * (1 - 0.12 * u / far))
    }
    for (let round = 0; round < 6; round++) {
        if (i.mode === "held") {
            q[1][0] = x
            q[1][1] = y - 1.5 * u
        } else if (i.mode === "hang") {
            q[4][0] = x - 0.05 * u
            q[6][0] = x + 0.05 * u
            q[4][1] = q[6][1] = y - 2.2 * u
        }
        for (const l of LINKS)
            tie(q[l[0]], q[l[1]], l[2] * u, false)
        tie(q[0], q[2], (TRUNK + HEAD) * 0.88 * u, true)
        for (const k of [[0, 7, 8, 1], [0, 9, 10, 1], [1, 3, 4, -1], [1, 5, 6, -1]])
            hinge(q[k[0]], q[k[1]], q[k[2]], k[3] * i.face)
        for (let n = 0; n < q.length; n++) {
            const floor = i.floor - (n === 2 ? 0.16 : SOLE) * u
            const deep = q[n][1] - floor
            if (deep > 0 && deep < 0.7 * u) {
                q[n][1] = floor
                if (round === 0) {
                    r.old[n][1] = floor + (r.old[n][1] < floor ? (floor - r.old[n][1]) * 0.25 : 0)
                    r.old[n][0] += (q[n][0] - r.old[n][0]) * 0.35
                }
            }
        }
    }
    const pullX = i.mode === "fall" ? x - q[0][0] : lying ? (x - q[0][0]) * 0.12 : 0
    const pullY = i.mode === "fall" ? y - TALL * u - q[0][1] : 0
    if (pullX !== 0 || pullY !== 0)
        shift(r, pullX, pullY)
}

function shift(r, dx, dy) {
    for (const list of [r.q, r.old])
        for (const p of list) {
            p[0] += dx
            p[1] += dy
        }
}

function tie(a, b, long, least) {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const d = Math.max(0.001, Math.hypot(dx, dy))
    if (least && d >= long)
        return
    const k = (d - long) / d / 2
    a[0] += dx * k
    a[1] += dy * k
    b[0] -= dx * k
    b[1] -= dy * k
}

function hinge(a, b, c, side) {
    const cross = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) * side
    if (cross <= 0)
        return
    b[0] += ((a[0] + c[0]) / 2 - b[0]) * 0.3
    b[1] += ((a[1] + c[1]) / 2 - b[1]) * 0.3
}

export function advance(r, input, dt) {
    const i = Object.assign({ mode: "stand", t: 0, face: 1, style: PLAIN, gaze: 0, floor: input.y, vx: 0, tossed: false, ledge: false, flip: false }, input)
    if (Math.hypot(i.x - r.x, i.y - r.y) > 6 * r.u) {
        const dx = i.x - r.x
        const dy = i.y - r.y
        shift(r, dx, dy)
        r.x = i.x
        r.y = i.y
    }
    r.u = i.u
    const limp = LIMP.includes(i.mode)
    if (limp && !r.limp)
        loosen(r, i.mode === "trip" ? 6 * i.face : i.mode === "fall" ? clamp(i.vx * 0.7, -11, 11) : 0)
    else if (!limp && r.limp)
        seize(r)
    else if (limp && i.mode === "fall" && r.mode === "held")
        for (let n = 1; n < r.q.length; n++) {
            const w = clamp(i.vx * 0.35, -7, 7) * STEP
            r.old[n][0] += w * (r.q[n][1] - r.q[0][1])
            r.old[n][1] -= w * (r.q[n][0] - r.q[0][0])
        }
    r.limp = limp
    r.mode = i.mode
    r.owed = Math.min(0.1, r.owed + dt)
    const steps = Math.floor(r.owed / STEP + 0.0001)
    r.owed -= steps * STEP
    const fromX = r.x
    const fromY = r.y
    for (let n = 1; n <= steps; n++) {
        const x = fromX + (i.x - fromX) * n / steps
        const y = fromY + (i.y - fromY) * n / steps
        if (limp)
            swing(r, i, x, y)
        else
            animate(r, i, x, y)
    }
    if (!limp && steps > 0)
        draw(r)
    return r
}
