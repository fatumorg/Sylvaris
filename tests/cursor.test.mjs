import { test } from "node:test"
import assert from "node:assert/strict"
import { DEFAULT_CURSOR, validateCursor, validName, parseSize, systemSize, colorsFor, plan, setCommand, envCommands, clickCommand, holdsCursors } from "../shell/lib/cursor.mjs"

const theme = { accent: "#e5484d", base: "#1a0a0c", text: "#f5e9ea" }
const values = (cursor, legacy) => ({ cursor: Object.assign({}, DEFAULT_CURSOR, cursor), access: { cursor: legacy || 0 } })

test("validateCursor keeps good values and drops bad ones", () => {
    assert.deepEqual(validateCursor(null), DEFAULT_CURSOR)
    const good = { theme: "Bibata-Modern-Classic", size: 20, colors: "custom", fill: "#112233", outline: "#ABCDEF", shake: true, ripple: true }
    assert.deepEqual(validateCursor(good), good)
    assert.deepEqual(validateCursor({ theme: "../x", size: 500, colors: "neon", fill: "red", outline: 4, shake: 1, ripple: "yes" }), DEFAULT_CURSOR)
})

test("theme names cannot break out of a command", () => {
    for (const bad of ["", "a/b", "a\"b", "a'b", "a\\b", "a\nb", 5])
        assert.equal(validName(bad), false)
    assert.equal(setCommand("hyprland", "a\"b", 24), null)
    assert.deepEqual(envCommands("hyprland", true, "a\"b", 24), [])
})

test("sizes", () => {
    assert.equal(parseSize("system"), 0)
    assert.equal(parseSize("48"), 48)
    assert.equal(parseSize("8"), 8)
    for (const bad of ["7", "200", "big", "20.5"])
        assert.throws(() => parseSize(bad))
    assert.equal(systemSize("5"), 24)
    assert.equal(systemSize("32"), 32)
})

test("theme colors take the accent with the outline that stands out", () => {
    assert.deepEqual(colorsFor(validateCursor({}), theme), [])
    assert.deepEqual(colorsFor(validateCursor({ colors: "custom", fill: "#111111", outline: "#eeeeee" }), theme), ["#111111", "#eeeeee"])
    assert.deepEqual(colorsFor(validateCursor({ colors: "theme" }), { accent: "#ffffff", base: "#050505", text: "#e8e8e8" }), ["#ffffff", "#050505"])
    assert.deepEqual(colorsFor(validateCursor({ colors: "theme" }), { accent: "#202020", base: "#050505", text: "#e8e8e8" }), ["#202020", "#e8e8e8"])
})

test("nothing is touched until something is chosen", () => {
    assert.deepEqual(plan(values({ ripple: true }), theme, "20"), [])
    assert.deepEqual(plan(values({ theme: "A" }), theme, "20"), ["A", "20", "0"])
    assert.deepEqual(plan(values({ size: 32, shake: true }), theme, ""), ["", "32", "1"])
    assert.deepEqual(plan(values({}, 48), theme, ""), ["", "48", "0"])
    assert.equal(plan(values({ colors: "theme" }), theme, "").length, 5)
})

test("commands per compositor", () => {
    assert.deepEqual(setCommand("hyprland", "A B", 24), ["hyprctl", "setcursor", "A B", "24"])
    assert.deepEqual(setCommand("sway", "A B", 24), ["swaymsg", "seat * xcursor_theme \"A B\" 24"])
    assert.equal(setCommand("niri", "A", 24), null)
    assert.match(envCommands("hyprland", true, "A", 24)[1][2], /^hl\.env\("XCURSOR_THEME", "A"\) hl\.env\("XCURSOR_SIZE", "24"\)/)
    assert.deepEqual(envCommands("hyprland", false, "A", 24)[1], ["hyprctl", "keyword", "env", "XCURSOR_THEME,A"])
    assert.deepEqual(envCommands("sway", false, "A", 24), [["dbus-update-activation-environment", "--systemd", "XCURSOR_THEME=A", "XCURSOR_SIZE=24"]])
    assert.match(clickCommand("hyprland", true, true)[2], /non_consuming = true/)
    assert.doesNotMatch(clickCommand("hyprland", true, false)[2], /hl\.bind/)
    assert.equal(clickCommand("hyprland", false, false), null)
    assert.equal(clickCommand("sway", false, true), null)
})

test("SylFiles offers cursor files and packs only", () => {
    for (const yes of ["a.cur", "Busy.ANI", "Bibata.tar.xz", "neon-cursors.zip"])
        assert.equal(holdsCursors(yes), true)
    for (const no of ["photos.zip", "cursor.txt", "a.tar.gz"])
        assert.equal(holdsCursors(no), false)
})
