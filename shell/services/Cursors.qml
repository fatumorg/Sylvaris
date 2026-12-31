pragma Singleton

import QtQuick
import SylStack
import "../lib/cursor.mjs" as C

Singleton {
    id: root

    readonly property var cfg: Settings.values.cursor
    readonly property bool enabled: Settings.values.parts.cursor !== false
    readonly property string helper: Stack.shellDir + "/helpers/cursor.py"
    readonly property string envSize: Stack.env("XCURSOR_SIZE") || ""
    readonly property int size: C.sizeOf(Settings.values) || C.systemSize(root.envSize)
    readonly property var colors: C.colorsFor(root.cfg, Theme.target)
    readonly property string wanted: root.enabled ? JSON.stringify(C.plan(Settings.values, Theme.target, root.envSize)) : "[]"
    property string done: "[]"
    property string running: ""
    property string appliedTheme: ""
    property int appliedSize: 0
    property int large: 0
    property bool big: false
    property var themes: []
    property string system: ""
    property bool loaded: false
    property bool watching: false
    property string notice: ""
    property string error: ""
    readonly property bool busy: user.running || job.running
    readonly property var current: {
        const name = root.cfg.theme !== "" ? root.cfg.theme : root.system;
        return root.themes.find(t => t.name === name) || null;
    }

    function pick(name: string): void {
        if (name !== "" && name !== "system" && !C.validName(name))
            throw new Error("usage: cursor theme <system|name>");
        Settings.put("cursor.theme", name === "system" ? "" : name);
    }

    function resize(text: string): void {
        const n = C.parseSize(text);
        if (Settings.values.access.cursor !== 0)
            Settings.put("access.cursor", 0);
        Settings.put("cursor.size", n);
    }

    function paint(mode: string, fill: string, outline: string): void {
        if (C.COLORS.indexOf(mode) < 0 || [fill, outline].some(c => c !== "" && !/^#[0-9a-fA-F]{6}$/.test(c)))
            throw new Error("usage: cursor colors <" + C.COLORS.join("|") + "> [#fill] [#outline]");
        if (fill !== "")
            Settings.put("cursor.fill", fill);
        if (outline !== "")
            Settings.put("cursor.outline", outline);
        Settings.put("cursor.colors", mode);
    }

    function clear(): void {
        for (const key of ["theme", "size", "colors", "fill", "outline"])
            Settings.reset("cursor." + key);
    }

    function bring(path: string): void {
        if (path.trim() === "")
            throw new Error("usage: cursor import <archive, folder, .cur or .ani>");
        root.start(["import", path.trim()]);
    }

    function forget(name: string): void {
        if (root.cfg.theme === name)
            root.pick("");
        root.start(["remove", name]);
    }

    function start(args: var): void {
        if (Demo.enabled || job.running)
            return;
        root.notice = "";
        root.error = "";
        job.command = ["python3", "-I", root.helper].concat(args);
        job.running = true;
    }

    function refresh(): void {
        if (!root.watching)
            return;
        if (lister.running) {
            relist.restart();
            return;
        }
        lister.command = ["python3", "-I", root.helper, "list"].concat(root.colors);
        lister.running = true;
    }

    function apply(): void {
        if (root.wanted === root.done || user.running)
            return;
        if (Demo.enabled) {
            root.done = root.wanted;
            return;
        }
        const args = JSON.parse(root.wanted);
        root.running = root.wanted;
        user.command = ["python3", "-I", root.helper].concat(args.length === 0 ? ["reset"] : ["use"].concat(args));
        user.running = true;
    }

    function push(): void {
        if (Demo.enabled || root.appliedTheme === "")
            return;
        const set = C.setCommand(Compositor.name, root.appliedTheme, root.big && root.large > 0 ? root.large : root.appliedSize);
        if (set !== null)
            Stack.execDetached(set);
    }

    function announce(): void {
        root.push();
        if (Demo.enabled || root.appliedTheme === "")
            return;
        Stack.setEnv("XCURSOR_THEME", root.appliedTheme);
        Stack.setEnv("XCURSOR_SIZE", String(root.appliedSize));
        for (const cmd of C.envCommands(Compositor.name, Compositor.usingLua, root.appliedTheme, root.appliedSize))
            Stack.execDetached(cmd);
    }

    function parse(text: string): var {
        try {
            return JSON.parse(text);
        } catch (e) {
            return {
                ok: false,
                error: "The cursor helper stopped early"
            };
        }
    }

    function state(): var {
        return {
            theme: root.cfg.theme,
            size: root.size,
            colors: root.cfg.colors,
            applied: root.appliedTheme,
            wanted: JSON.parse(root.wanted),
            big: root.big,
            themes: root.themes.map(t => t.name),
            system: root.system,
            notice: root.notice,
            error: root.error
        };
    }

    onWantedChanged: settle.restart()
    onBigChanged: root.push()
    onColorsChanged: relist.restart()
    onWatchingChanged: root.refresh()
    Component.onCompleted: root.apply()

    Timer {
        id: settle
        interval: 200
        onTriggered: root.apply()
    }

    Timer {
        id: relist
        interval: 250
        onTriggered: root.refresh()
    }

    Process {
        id: user
        stdout: StdioCollector {
            onStreamFinished: {
                const r = root.parse(text);
                if (r.ok) {
                    root.error = "";
                    if (root.running === "[]") {
                        root.appliedTheme = root.system || Stack.env("XCURSOR_THEME") || "default";
                        root.appliedSize = C.systemSize(root.envSize);
                        root.large = 0;
                    } else {
                        root.appliedTheme = r.theme;
                        root.appliedSize = r.size;
                        root.large = r.large;
                    }
                    root.announce();
                } else {
                    root.error = r.error;
                }
            }
        }
        onExited: {
            root.done = root.running;
            settle.restart();
        }
    }

    Process {
        id: lister
        stdout: StdioCollector {
            onStreamFinished: {
                const r = root.parse(text);
                if (r.ok) {
                    root.themes = r.themes;
                    root.system = r.system;
                }
                root.loaded = true;
            }
        }
    }

    Process {
        id: job
        stdout: StdioCollector {
            onStreamFinished: {
                const r = root.parse(text);
                if (!r.ok) {
                    root.error = r.error;
                    return;
                }
                if (r.added !== undefined) {
                    root.notice = "Added " + r.added.join(", ");
                    root.pick(r.added[0]);
                }
                relist.restart();
            }
        }
    }
}
