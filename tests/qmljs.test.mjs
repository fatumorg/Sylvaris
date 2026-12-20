import { test } from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"

test("shell/lib avoids JavaScript that the QML engine does not have", () => {
    const dir = new URL("../shell/lib/", import.meta.url)
    for (const f of readdirSync(dir).filter(f => f.endsWith(".mjs"))) {
        const text = readFileSync(new URL(f, dir), "utf8")
        for (const bad of ["Object.fromEntries", "Object.hasOwn(", ".flatMap(", "structuredClone(", ".replaceAll("])
            assert.ok(text.indexOf(bad) < 0, f + " uses " + bad)
    }
})

test("no Popup part shadows a Popup function", () => {
    const shell = new URL("../shell/", import.meta.url)
    const own = text => [...text.matchAll(/^    function (\w+)\(/gm)].map(m => m[1])
    const base = own(readFileSync(new URL("components/Popup.qml", shell), "utf8"))
    for (const f of readdirSync(shell, { recursive: true }).filter(f => f.endsWith(".qml"))) {
        const text = readFileSync(new URL(f, shell), "utf8")
        if (!/^Popup \{/m.test(text))
            continue
        for (const name of own(text))
            assert.ok(!base.includes(name), f + " redefines Popup." + name)
    }
})
