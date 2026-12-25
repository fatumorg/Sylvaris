const REST = { bob: 0, lean: 0, nod: 0, armL: 14, foreL: 8, armR: -14, foreR: -8, legL: 7, shinL: 0, legR: -7, shinR: 0, tool: false, wide: 1, tall: 1, roll: 0 }

const wave = (t, speed, size) => Math.sin(t * speed) * size

export function pose(name, t, quirk) {
    const q = quirk || 0
    const make = o => Object.assign({}, REST, o)
    const stride = (speed, size, lean) => {
        const a = wave(t + q, speed, size)
        return make({ bob: Math.abs(Math.cos((t + q) * speed)) * size / 380, lean: lean, armL: -a * 0.8, foreL: -18 - size * 0.5, armR: a * 0.8, foreR: -18 - size * 0.5, legL: a, shinL: Math.max(0, -Math.cos((t + q) * speed)) * size, legR: -a, shinR: Math.max(0, Math.cos((t + q) * speed)) * size })
    }
    if (name === "walk")
        return stride(8 + q, 26, 4)
    if (name === "run")
        return stride(14 + q, 46, 18)
    if (name === "leap")
        return make({ lean: 14, nod: -10, armL: 150, foreL: 12, armR: -120, foreR: -12, legL: -62, shinL: 24, legR: 48, shinR: 30, wide: 0.93, tall: 1.08 })
    if (name === "land") {
        const k = Math.exp(-t * 9)
        return make({ bob: -0.3 * k, armL: 60 * k + 14, armR: -60 * k - 14, legL: -40 * k + 7, shinL: 60 * k, legR: -30 * k - 7, shinR: 60 * k, wide: 1 + 0.22 * k, tall: 1 - 0.24 * k })
    }
    if (name === "skid")
        return make({ bob: -0.14, lean: -20 * Math.exp(-t * 3), nod: 12, armL: 80, armR: -70 + wave(t, 24, 16), legL: -46, shinL: 6, legR: -22, shinR: 34 })
    if (name === "trip") {
        const down = Math.min(1, t * 4)
        const up = Math.max(0, (t - 1.1) * 2.5)
        const k = down * (1 - Math.min(1, up))
        return make({ bob: -0.6 * k, lean: 86 * k, nod: -20 * k, armL: -150 * k, armR: -165 * k, legL: 70 * k + wave(t, 18, 10) * k, legR: 62 * k })
    }
    if (name === "offer")
        return make({ lean: 6, nod: -4 + wave(t, 5, 4), armL: -80, foreL: -10, armR: -76, foreR: -10 })
    if (name === "steady")
        return make({ lean: 10, nod: -22 + wave(t, 1.6, 5), armL: -100, foreL: -20 + wave(t, 3, 4), armR: -84, foreR: -20, legL: 24, legR: -22 })
    if (name === "point")
        return make({ lean: 12, nod: wave(t, 14, 5), armR: -92 + wave(t, 16, 6), foreR: 0, armL: 40, foreL: -80, legL: 18, legR: -16 })
    if (name === "sneak")
        return stride(5, 20, 26)
    if (name === "climb")
        return make({ armL: 165 + wave(t, 9, 20), foreL: 0, armR: 165 - wave(t, 9, 20), foreR: 0, legL: 24 + wave(t, 9, 20), shinL: 40, legR: 24 - wave(t, 9, 20), shinR: 40 })
    if (name === "sleep")
        return make({ bob: -0.62, lean: 82, nod: 6 + wave(t, 1.4, 3), armL: 40, armR: 30, legL: -80, shinL: 20, legR: -70, shinR: 30 })
    if (name === "sit" || name === "sulk")
        return make({ bob: -0.42, lean: name === "sulk" ? 14 : -6, nod: name === "sulk" ? 24 : wave(t + q, 0.9, 7), armL: name === "sulk" ? -60 : 30, foreL: name === "sulk" ? -50 : 10, armR: name === "sulk" ? -50 : -10, legL: -88, shinL: 70 + wave(t + q, 2.2, name === "sit" ? 9 : 0), legR: -78, shinR: 66 })
    if (name === "gather")
        return make({ bob: -0.12, lean: 32, armR: -70 + wave(t, 9, 42), foreR: -20, armL: -50, foreL: -30, legL: 22, legR: -26, shinL: 18, tool: true })
    if (name === "lay")
        return make({ lean: 8, armL: -92 + wave(t, 7, 10), foreL: -14, armR: -84 + wave(t, 7, 10), foreR: -14 })
    if (name === "cheer")
        return make({ bob: Math.abs(wave(t + q, 7, 0.3)), armL: 160 + wave(t, 11, 14), foreL: 10, armR: -160 - wave(t, 11, 14), foreR: -10, legL: 16, legR: -16 })
    if (name === "dance")
        return make({ bob: Math.abs(wave(t, 5 + q, 0.12)), lean: wave(t, 2.5 + q, 14), nod: -wave(t, 5 + q, 12), armL: 100 + wave(t, 5 + q, 55), foreL: 40, armR: -100 + wave(t, 5 + q, 55), foreR: -40, legL: 14 + wave(t, 5 + q, 18), legR: -14 + wave(t, 5 + q, 18), shinR: 20 })
    if (name === "talk")
        return make({ nod: wave(t + q, 3.1, 8), armR: -40 + wave(t + q, 4.3, 26), foreR: -50 + wave(t, 6.1, 18), armL: 18 })
    if (name === "wave")
        return make({ lean: -4, nod: -6, armR: -150, foreR: wave(t, 11, 34) })
    if (name === "eat")
        return make({ nod: 8 + wave(t, 8, 6), armR: -70, foreR: -95 + wave(t, 8, 8), armL: -40, foreL: -80 })
    if (name === "search")
        return make({ bob: -0.16, lean: 38, nod: wave(t, 2.2, 22), armL: -30 + wave(t, 6, 16), armR: -46 - wave(t, 6, 16), legL: 20, shinL: 20, legR: -26 })
    if (name === "look")
        return make({ nod: wave(t + q, 1.3, 16), armR: -120, foreR: -70 })
    if (name === "held" || name === "fall")
        return make({ lean: wave(t, 5, 9), armL: 130 + wave(t, 13, 30), armR: -130 + wave(t, 11, 30), legL: 24 + wave(t, 12, 24), shinL: 26, legR: -24 + wave(t, 10, 24), shinR: 26 })
    return make({ bob: wave(t + q, 1.7, 0.015), nod: wave(t + q, 0.7, 4) })
}
