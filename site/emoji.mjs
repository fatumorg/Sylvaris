import { readFileSync, writeFileSync } from "node:fs"

const source = process.argv[2]
if (!source) {
    console.error("usage: node site/emoji.mjs <emoji-test.txt>")
    process.exit(2)
}

const groups = []
const rows = []
let group = ""
for (const line of readFileSync(source, "utf8").split("\n")) {
    const g = /^# group: (.+)$/.exec(line)
    if (g) {
        group = g[1].trim()
        continue
    }
    const m = /^[0-9A-F ]+;\s*fully-qualified\s*#\s*(\S+)\s+E[\d.]+\s+(.+)$/.exec(line)
    if (!m || group === "Component" || /skin tone/.test(m[2]))
        continue
    if (!groups.includes(group))
        groups.push(group)
    rows.push([m[1], m[2].trim(), groups.indexOf(group)])
}

const out = "export const GROUPS = " + JSON.stringify(groups) + "\n\nexport const EMOJI = [\n" + rows.map(r => "    " + JSON.stringify(r)).join(",\n") + "\n]\n"
writeFileSync(new URL("../shell/lib/emojiData.mjs", import.meta.url), out)
console.log(rows.length + " emoji in " + groups.length + " groups")
