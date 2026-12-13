import { test } from "node:test"
import assert from "node:assert/strict"
import { EMOJI, GROUPS } from "../shell/lib/emojiData.mjs"
import { DEFAULT_EMOJI, validateEmoji, search, pushRecent, inGroup, isEmoji } from "../shell/lib/emoji.mjs"

test("the list holds whole sequences and no skin-tone or component entries", () => {
    const chars = EMOJI.map(e => e[0])
    assert.ok(chars.includes("❤️"))
    assert.ok(chars.includes("🧑‍💻"))
    assert.ok(!chars.some(c => /[\u{1F3FB}-\u{1F3FF}]/u.test(c)))
    assert.ok(!GROUPS.includes("Component"))
    assert.equal(new Set(chars).size, chars.length)
    assert.ok(EMOJI.every(e => Number.isInteger(e[2]) && e[2] >= 0 && e[2] < GROUPS.length))
})

test("search matches every word as a prefix of a name word", () => {
    assert.ok(search(EMOJI, "red heart").some(e => e[0] === "❤️"))
    assert.ok(search(EMOJI, "  HEA  ").some(e => e[0] === "❤️"))
    assert.ok(search(EMOJI, "tech").some(e => e[0] === "🧑‍💻"))
    assert.ok(!search(EMOJI, "eart").some(e => e[0] === "❤️"))
    assert.deepEqual(search(EMOJI, "xyzq"), [])
    assert.equal(search(EMOJI, ""), EMOJI)
})

test("pushRecent moves a pick to the front, drops repeats and caps the list", () => {
    assert.deepEqual(pushRecent(["a", "b", "c"], "b", 3), ["b", "a", "c"])
    assert.deepEqual(pushRecent(["a", "b", "c"], "d", 3), ["d", "a", "b"])
    assert.deepEqual(pushRecent(["a"], "b", 0), [])
    assert.deepEqual(pushRecent("junk", "b", 2), ["b"])
    assert.deepEqual(pushRecent([1, null, "a"], "b", 5), ["b", "a"])
})

test("inGroup keeps one group's entries", () => {
    const smileys = inGroup(EMOJI, GROUPS.indexOf("Smileys & Emotion"))
    assert.ok(smileys.length > 50)
    assert.ok(smileys.some(e => e[0] === "😀"))
    assert.ok(!smileys.some(e => e[0] === "🧑‍💻"))
})

test("validateEmoji keeps a recent count from 0 to 64", () => {
    assert.deepEqual(validateEmoji(undefined), DEFAULT_EMOJI)
    assert.equal(validateEmoji({ recent: 0 }).recent, 0)
    assert.equal(validateEmoji({ recent: 64 }).recent, 64)
    assert.equal(validateEmoji({ recent: 65 }).recent, DEFAULT_EMOJI.recent)
    assert.equal(validateEmoji({ recent: 2.5 }).recent, DEFAULT_EMOJI.recent)
    assert.equal(validateEmoji([]).recent, DEFAULT_EMOJI.recent)
})

test("isEmoji accepts only whole entries from the list", () => {
    assert.equal(isEmoji(EMOJI, "❤️"), true)
    assert.equal(isEmoji(EMOJI, "🧑‍💻"), true)
    assert.equal(isEmoji(EMOJI, "\n"), false)
    assert.equal(isEmoji(EMOJI, "hello"), false)
    assert.equal(isEmoji(EMOJI, "❤️\n"), false)
    assert.equal(isEmoji(EMOJI, ""), false)
    assert.equal(isEmoji(EMOJI, 5), false)
})
