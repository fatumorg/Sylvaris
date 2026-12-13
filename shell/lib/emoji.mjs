export const DEFAULT_EMOJI = { recent: 24 }

export function validateEmoji(raw) {
    const v = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {}
    return Object.assign({}, v, {
        recent: Number.isInteger(v.recent) && v.recent >= 0 && v.recent <= 64 ? v.recent : DEFAULT_EMOJI.recent
    })
}

export function search(list, query) {
    const words = String(query || "").trim().toLowerCase().split(/\s+/).filter(w => w !== "")
    if (words.length === 0)
        return list
    return list.filter(e => {
        const name = e[1].toLowerCase().split(/[\s:,]+/)
        return words.every(w => name.some(n => n.indexOf(w) === 0))
    })
}

export function inGroup(list, group) {
    return list.filter(e => e[2] === group)
}

export function pushRecent(recent, pick, max) {
    const old = Array.isArray(recent) ? recent.filter(c => typeof c === "string" && c !== "" && c !== pick) : []
    return [pick].concat(old).slice(0, Math.max(0, max))
}

export function isEmoji(list, c) {
    return typeof c === "string" && c !== "" && list.some(e => e[0] === c)
}
