export function pickScreen(names, wanted) {
    if (!Array.isArray(names) || names.length === 0)
        return -1
    const i = names.indexOf(wanted)
    return i < 0 ? 0 : i
}

export function roomHeight(screenHeight, bar, barHeight, barMargin, edgeMargin) {
    const horizontal = bar !== null && typeof bar === "object" && bar.enabled !== false && (bar.position === "top" || bar.position === "bottom")
    const reserve = horizontal ? barHeight + (bar.floating ? barMargin : 0) : 0
    return Math.max(0, screenHeight - reserve - 2 * edgeMargin)
}

export function screenAt(screens, x, y) {
    if (!Array.isArray(screens) || !Number.isFinite(x) || !Number.isFinite(y))
        return null
    for (let i = 0; i < screens.length; i++) {
        const s = screens[i]
        if (x >= s.x && x < s.x + s.width && y >= s.y && y < s.y + s.height)
            return { index: i, x: x - s.x, y: y - s.y }
    }
    return null
}

export function belowPoint(at, screenWidth, screenHeight, width, height, edge, gap) {
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
    const x = clamp(Math.round(at.x - width / 2), edge, Math.max(edge, screenWidth - width - edge))
    const below = at.y + gap
    const above = at.y - gap - height
    const y = below + height <= screenHeight - edge ? below : above >= edge ? above : clamp(below, edge, Math.max(edge, screenHeight - height - edge))
    return { x: x, y: y }
}
