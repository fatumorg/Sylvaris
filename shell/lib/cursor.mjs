export const COLORS = ["original", "theme", "custom"]
export const DEFAULT_CURSOR = { theme: "", size: 0, colors: "original", fill: "#000000", outline: "#ffffff", shake: false, ripple: false }
export const SMALLEST = 8
export const LARGEST = 128
export const CLICK = "sylclick"

const HEX = /^#[0-9a-fA-F]{6}$/
const NAME = /^[^/'"\\\u0000-\u001f]{1,120}$/

export function validName(name) {
    return typeof name === "string" && NAME.test(name)
}

function validSize(n) {
    return Number.isInteger(n) && n >= SMALLEST && n <= LARGEST
}

export function holdsCursors(name) {
    return /\.(cur|ani)$/i.test(name) || /cursor|bibata/i.test(name) && /\.(zip|tar|tgz|txz|tbz2?|tar\.\w+)$/i.test(name)
}

export function validateCursor(raw) {
    const v = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {}
    const d = DEFAULT_CURSOR
    return Object.assign({}, v, {
        theme: validName(v.theme) ? v.theme : d.theme,
        size: validSize(v.size) ? v.size : d.size,
        colors: COLORS.includes(v.colors) ? v.colors : d.colors,
        fill: HEX.test(v.fill) ? v.fill : d.fill,
        outline: HEX.test(v.outline) ? v.outline : d.outline,
        shake: v.shake === true,
        ripple: v.ripple === true
    })
}

export function sizeOf(values) {
    return values.cursor.size || values.access.cursor
}

export function systemSize(text) {
    const n = Number(text)
    return validSize(n) ? n : 24
}

export function parseSize(text) {
    if (text === "system")
        return 0
    const n = Number(text)
    if (n !== 0 && !validSize(n))
        throw new Error("usage: cursor size <system|" + SMALLEST + ".." + LARGEST + ">")
    return n
}

function light(hex) {
    const n = parseInt(hex.slice(1, 7), 16)
    return 0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)
}

export function colorsFor(cfg, theme) {
    if (cfg.colors === "custom")
        return [cfg.fill, cfg.outline]
    if (cfg.colors === "theme")
        return [theme.accent, Math.abs(light(theme.accent) - light(theme.base)) >= Math.abs(light(theme.accent) - light(theme.text)) ? theme.base : theme.text]
    return []
}

export function plan(values, theme, envSize) {
    const cfg = values.cursor
    const size = sizeOf(values)
    if (cfg.theme === "" && size === 0 && cfg.colors === "original" && !cfg.shake)
        return []
    return [cfg.theme, String(size || systemSize(envSize)), cfg.shake ? "1" : "0"].concat(colorsFor(cfg, theme))
}

export function setCommand(compositor, theme, size) {
    if (!validName(theme) || !Number.isInteger(size))
        return null
    if (compositor === "hyprland")
        return ["hyprctl", "setcursor", theme, String(size)]
    if (compositor === "sway")
        return ["swaymsg", "seat * xcursor_theme \"" + theme + "\" " + size]
    return null
}

export function envCommands(compositor, usingLua, theme, size) {
    if (!validName(theme) || !Number.isInteger(size))
        return []
    const started = [["dbus-update-activation-environment", "--systemd", "XCURSOR_THEME=" + theme, "XCURSOR_SIZE=" + size]]
    if (compositor !== "hyprland")
        return started
    const pairs = [["XCURSOR_THEME", theme], ["XCURSOR_SIZE", String(size)], ["HYPRCURSOR_THEME", theme], ["HYPRCURSOR_SIZE", String(size)]]
    if (usingLua)
        return started.concat([["hyprctl", "eval", pairs.map(p => "hl.env(\"" + p[0] + "\", \"" + p[1] + "\")").join(" ")]])
    return started.concat(pairs.map(p => ["hyprctl", "keyword", "env", p.join(",")]))
}

export function clickCommand(compositor, usingLua, on) {
    if (compositor !== "hyprland")
        return null
    if (usingLua)
        return ["hyprctl", "eval", "if sylvaris_click then pcall(function() sylvaris_click:remove() end) sylvaris_click = nil end" + (on ? " sylvaris_click = hl.bind(\"mouse:272\", hl.dsp.event(\"" + CLICK + "\"), { non_consuming = true, ignore_mods = true })" : "")]
    return on ? ["hyprctl", "keyword", "bindni", ",mouse:272,event," + CLICK] : null
}
