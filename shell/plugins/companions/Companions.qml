pragma Singleton

import QtQuick
import SylStack
import qs
import qs.services
import "../../lib/companions.mjs" as C

Singleton {
    id: root

    readonly property var cfg: Settings.values.companions
    readonly property bool enabled: Settings.values.plugins.enabled.companions === true
    readonly property string storePath: (Stack.env("XDG_STATE_HOME") || Stack.env("HOME") + "/.local/state") + "/sylvaris/companions.json"
    readonly property string packDir: (Stack.env("XDG_CONFIG_HOME") || Stack.env("HOME") + "/.config") + "/sylvaris/companions"
    readonly property var screens: Stack.screens.filter(s => root.cfg.screens.length === 0 || root.cfg.screens.indexOf(s.name) >= 0)
    readonly property var places: root.screens.slice().sort((a, b) => a.x - b.x).map(s => ({
                name: s.name,
                cols: Math.floor(s.width / root.cfg.cell)
            }))
    property var pack: null
    property string packError: ""
    readonly property var cast: root.pack !== null ? root.pack.folk.slice(0, root.cfg.count) : C.CAST.slice(0, root.cfg.count)
    readonly property string castKey: root.cast.map(c => c.id).join() + "|" + root.places.map(p => p.name + p.cols).join()
    property var world: null
    property var showing: ({})
    readonly property bool visible: Object.keys(root.showing).some(k => root.showing[k] === true)
    property var before: ({})
    property real last: 0
    property real owed: 0
    property int debt: 0
    property int frame: 0
    property int stamp: 0
    property int built: 0
    property string holding: ""
    property var pointer: null
    property var layout: ({})
    property var sizes: ({})
    property real stillSince: Date.now()
    property var feet: ({})
    property bool night: false

    signal advanced

    function show(screen: string, on: bool): void {
        if ((root.showing[screen] === true) === on)
            return;
        const next = Object.assign({}, root.showing);
        next[screen] = on;
        root.showing = next;
    }

    function measure(screen: string, width: real, height: real, cell: real): void {
        const next = Object.assign({}, root.sizes);
        next[screen] = {
            width: width,
            height: height,
            cell: cell
        };
        root.sizes = next;
        root.arrange();
    }

    function arrange(): void {
        const w = root.world;
        if (w === null)
            return;
        const feet = {};
        for (const name of Object.keys(root.sizes)) {
            const z = root.sizes[name];
            const l = root.layout[name];
            const ground = z.height - (l === undefined ? 0 : l.bottom);
            feet[name] = ground;
            const list = l === undefined || !root.cfg.windows ? [] : l.windows.map(o => ({
                        id: o.id,
                        x0: o.x / z.cell,
                        x1: (o.x + o.w) / z.cell,
                        y0: (ground - o.y - o.h) / z.cell,
                        y1: (ground - o.y) / z.cell
                    }));
            C.setWindows(w, name, list, ground / z.cell);
        }
        if (JSON.stringify(feet) !== JSON.stringify(root.feet))
            root.feet = feet;
    }

    function hear(line: string): void {
        let v;
        try {
            v = JSON.parse(line);
        } catch (e) {
            return;
        }
        if (JSON.stringify(v.screens) !== JSON.stringify(root.layout)) {
            root.layout = v.screens;
            root.arrange();
        }
        if (!root.cfg.mouse || v.pointer === null)
            return;
        const now = Date.now();
        for (const name of Object.keys(v.screens)) {
            const m = v.screens[name];
            const z = root.sizes[name];
            const x = v.pointer[0] - m.x;
            const y = v.pointer[1] - m.y;
            if (z === undefined || x < 0 || y < 0 || x >= m.w || y >= m.h)
                continue;
            const was = root.pointer;
            const at = {
                place: name,
                x: x / z.cell,
                y: ((root.feet[name] || z.height) - y) / z.cell,
                speed: 0,
                back: false,
                t: now
            };
            if (was !== null && was.place === name) {
                const far = Math.hypot(at.x - was.x, at.y - was.y);
                at.speed = far / Math.max(0.05, (now - was.t) / 1000);
                if (far > 0.05) {
                    at.back = now - root.stillSince > 600000;
                    root.stillSince = now;
                }
            }
            root.pointer = at;
            return;
        }
        root.pointer = null;
    }

    function start(text: string): void {
        if (root.world !== null || root.places.length === 0)
            return;
        const saved = Demo.enabled ? null : C.load(text);
        root.world = saved === null ? C.createWorld(Demo.enabled ? 7 : Date.now() % 2147483647, root.places, root.cast) : C.fit(saved, root.places, root.cast);
        if (saved !== null && root.cfg.away && saved.log.length > 0) {
            const gone = (Date.now() - (saved.savedAt || saved.log[saved.log.length - 1].at)) / 1000;
            root.debt = Math.round(Math.max(0, Math.min(7200, gone)) * 5);
        }
        root.last = Date.now();
        root.arrange();
        root.refresh();
    }

    function refresh(): void {
        root.stamp++;
        root.built++;
    }

    function save(): void {
        if (root.world !== null && !Demo.enabled)
            store.setText(C.save(root.world));
    }

    function advance(dt: real): void {
        const w = root.world;
        w.now = Date.now() - root.debt * 200;
        C.step(w, dt, {
            night: root.night,
            pointer: root.pointer,
            mischief: root.cfg.mischief
        });
        if (root.pointer !== null)
            root.pointer.back = false;
    }

    function tick(): void {
        const now = Date.now();
        const dt = 1 / root.cfg.rate;
        root.owed = Math.min(5, root.owed + Math.max(0, (now - root.last) / 1000));
        root.last = now;
        let moved = false;
        while (root.owed >= dt) {
            if (root.owed < dt * 2) {
                const was = {};
                for (const f of root.world.folk)
                    was[f.id] = {
                        x: f.x,
                        y: f.y,
                        place: f.place
                    };
                root.before = was;
            }
            root.advance(dt);
            root.owed -= dt;
            moved = true;
        }
        if (moved)
            root.stamp++;
        if (root.visible)
            root.frame++;
    }

    function spot(f: var): var {
        const b = root.before[f.id];
        if (b === undefined || b.place !== f.place || f.held)
            return f;
        const k = Math.min(1, root.owed * root.cfg.rate);
        return {
            x: b.x + (f.x - b.x) * k,
            y: b.y + (f.y - b.y) * k
        };
    }

    function grab(id: string): void {
        C.grab(root.world, id);
        root.holding = id;
    }

    function carry(id: string, x: real, y: real): void {
        C.carry(root.world, id, x, y);
    }

    function release(id: string, vx: real, vy: real): void {
        C.release(root.world, id, vx, vy);
        root.holding = "";
    }

    function poke(id: string): void {
        if (root.world === null || !root.world.folk.some(f => f.id === id))
            throw new Error("nobody called " + id + " lives here; see sylvaris companions state");
        C.poke(root.world, id);
    }

    function hit(id: string, dir: real): void {
        if (root.world === null || !root.world.folk.some(f => f.id === id))
            throw new Error("nobody called " + id + " lives here; see sylvaris companions state");
        C.hit(root.world, id, dir);
    }

    function pet(id: string): void {
        C.pet(root.world, id);
    }

    function feed(id: string): void {
        if (root.world === null || !root.world.folk.some(f => f.id === id))
            throw new Error("nobody called " + id + " lives here; see sylvaris companions state");
        C.feed(root.world, id);
    }

    function story(): string {
        if (root.world === null)
            return "";
        return root.world.log.slice(-20).map(l => Qt.formatDateTime(new Date(l.at), "ddd HH:mm") + "  " + l.text).join("\n");
    }

    function skip(minutes: real): void {
        if (!(minutes > 0 && minutes <= 120))
            throw new Error("usage: companions skip <minutes, up to 120>");
        root.debt += Math.round(minutes * 300);
    }

    function reset(): void {
        root.debt = 0;
        root.world = C.createWorld(Date.now() % 2147483647, root.places, root.cast);
        root.arrange();
        root.refresh();
        root.save();
    }

    function state(): var {
        const out = root.world === null ? {
            folk: [],
            places: []
        } : C.summary(root.world);
        return Object.assign(out, {
            visible: root.visible,
            catchingUp: root.debt > 0,
            pack: root.pack === null ? "" : root.cfg.pack,
            error: root.packError
        });
    }

    onCastKeyChanged: {
        if (root.world !== null && root.places.length > 0) {
            C.fit(root.world, root.places, root.cast);
            root.refresh();
        }
    }
    Component.onDestruction: root.save()

    Timer {
        interval: root.visible ? Math.round(1000 / root.cfg.fps) : 1000
        running: root.enabled && root.world !== null && root.debt === 0 && !Tokens.paused
        repeat: true
        onTriggered: root.tick()
    }

    Timer {
        interval: 16
        running: root.enabled && root.world !== null && root.debt > 0
        repeat: true
        onTriggered: {
            const n = Math.min(150, root.debt);
            for (let i = 0; i < n; i++)
                root.advance(0.2);
            root.debt -= n;
            root.last = Date.now();
            root.before = {};
            root.refresh();
        }
    }

    Timer {
        interval: 60000
        running: root.enabled && root.world !== null
        repeat: true
        triggeredOnStart: true
        onTriggered: {
            const h = new Date().getHours();
            root.night = h >= 23 || h < 7;
            root.save();
        }
    }

    Process {
        id: eyes
        running: root.enabled && root.world !== null && root.visible && (root.cfg.mouse || root.cfg.windows)
        command: ["python3", "-I", Stack.shellDir + "/helpers/windows.py"]
        stdout: SplitParser {
            onRead: line => root.hear(line)
        }
        onRunningChanged: {
            if (!running) {
                root.pointer = null;
                root.layout = {};
                root.arrange();
            }
        }
    }

    Connections {
        target: Settings

        function onValuesChanged() {
            root.arrange();
        }
    }

    FileView {
        path: root.enabled ? root.storePath : ""
        id: store
        atomicWrites: true
        printErrors: false
        onLoaded: root.start(text())
        onLoadFailed: root.start("")
    }

    FileView {
        path: root.enabled && root.cfg.pack !== "" ? root.packDir + "/" + root.cfg.pack + "/pack.json" : ""
        printErrors: false
        watchChanges: true
        onFileChanged: reload()
        onPathChanged: {
            if (path === "") {
                root.pack = null;
                root.packError = "";
            }
        }
        onLoaded: {
            const p = Object.assign(C.readPack(text()), {
                dir: root.packDir + "/" + root.cfg.pack
            });
            root.pack = p.ok ? p : null;
            root.packError = p.error;
        }
        onLoadFailed: {
            root.pack = null;
            root.packError = "no pack.json in " + root.packDir + "/" + root.cfg.pack;
        }
    }
}
