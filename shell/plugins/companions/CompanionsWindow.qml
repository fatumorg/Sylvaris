import QtQuick
import SylStack
import qs.services
import "../../lib/companions.mjs" as C

PanelWindow {
    id: win

    required property var modelData
    readonly property string place: win.modelData.name
    readonly property var cfg: Companions.cfg
    readonly property real cell: win.width / Math.max(1, Math.floor(win.modelData.width / win.cfg.cell))
    readonly property var desk: Compositor.workspaces.find(w => w.output === win.place && w.active)
    readonly property var front: Compositor.activeWindow
    readonly property bool covered: win.front !== null && win.front.fullscreen === true && Compositor.focusedName() === win.place
    readonly property bool atDesk: win.cfg.workspaces.length === 0 || win.desk !== undefined && (win.cfg.workspaces.indexOf(win.desk.name) >= 0 || win.cfg.workspaces.indexOf(String(win.desk.index)) >= 0)
    readonly property bool shown: Companions.world !== null && !win.covered && win.atDesk
    property var hits: []

    function trace(): void {
        const w = Companions.world;
        if (w === null || !win.cfg.mouse) {
            if (win.hits.length > 0)
                win.hits = [];
            return;
        }
        const next = w.folk.map(f => f.place !== win.place ? null : {
                x: Math.round((f.x - 0.8) * win.cell),
                y: Math.round(win.height - (f.y + 2.3) * win.cell)
            });
        if (JSON.stringify(next) !== JSON.stringify(win.hits))
            win.hits = next;
    }

    screen: win.modelData
    visible: win.shown
    anchors {
        left: true
        right: true
        bottom: true
    }
    implicitHeight: Math.ceil((C.ROWS + 3) * win.cfg.cell)
    color: "transparent"
    exclusiveZone: 0
    WlrLayershell.layer: win.cfg.layer === "above" ? WlrLayer.Top : WlrLayer.Bottom
    WlrLayershell.namespace: "sylcompanions"
    WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
    mask: Region {
        Region { x: win.hits[0] ? win.hits[0].x : 0; y: win.hits[0] ? win.hits[0].y : 0; width: win.hits[0] ? win.cell * 1.6 : 0; height: win.hits[0] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[1] ? win.hits[1].x : 0; y: win.hits[1] ? win.hits[1].y : 0; width: win.hits[1] ? win.cell * 1.6 : 0; height: win.hits[1] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[2] ? win.hits[2].x : 0; y: win.hits[2] ? win.hits[2].y : 0; width: win.hits[2] ? win.cell * 1.6 : 0; height: win.hits[2] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[3] ? win.hits[3].x : 0; y: win.hits[3] ? win.hits[3].y : 0; width: win.hits[3] ? win.cell * 1.6 : 0; height: win.hits[3] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[4] ? win.hits[4].x : 0; y: win.hits[4] ? win.hits[4].y : 0; width: win.hits[4] ? win.cell * 1.6 : 0; height: win.hits[4] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[5] ? win.hits[5].x : 0; y: win.hits[5] ? win.hits[5].y : 0; width: win.hits[5] ? win.cell * 1.6 : 0; height: win.hits[5] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[6] ? win.hits[6].x : 0; y: win.hits[6] ? win.hits[6].y : 0; width: win.hits[6] ? win.cell * 1.6 : 0; height: win.hits[6] ? win.cell * 2.3 : 0 }
        Region { x: win.hits[7] ? win.hits[7].x : 0; y: win.hits[7] ? win.hits[7].y : 0; width: win.hits[7] ? win.cell * 1.6 : 0; height: win.hits[7] ? win.cell * 2.3 : 0 }
    }

    onShownChanged: Companions.show(win.place, win.shown)
    Component.onCompleted: Companions.show(win.place, win.shown)
    Component.onDestruction: Companions.show(win.place, false)

    Connections {
        target: Companions

        function onStampChanged() {
            win.trace();
            land.check();
        }

        function onBuiltChanged() {
            land.requestPaint();
        }
    }

    Canvas {
        id: land

        property string drawn: ""
        readonly property var tints: ({
                reed: ["#b9a55c", "#94813f"],
                clay: ["#c98f6b", "#a56d4c"],
                slate: ["#7d8894", "#5d6874"],
                glim: ["#ffe7a0", "#e8b960"]
            })

        function check(): void {
            const w = Companions.world;
            const p = w === null ? undefined : w.places[win.place];
            if (p === undefined)
                return;
            const now = Object.keys(p.blocks).join(";") + "|" + p.nodes.map(n => n.left).join() + "|" + p.projects.map(j => j.id + j.state).join();
            if (now !== land.drawn) {
                land.drawn = now;
                land.requestPaint();
            }
        }

        function block(g: var, x: real, y: real, c: real, m: string): void {
            const t = land.tints[m];
            g.fillStyle = t[0];
            g.beginPath();
            g.roundedRect(x + 0.5, y + 0.5, c - 1, c - 1, c * 0.22, c * 0.22);
            g.fill();
            g.strokeStyle = t[1];
            g.lineWidth = Math.max(1, c * 0.07);
            g.beginPath();
            if (m === "reed") {
                for (const k of [0.3, 0.5, 0.7]) {
                    g.moveTo(x + c * k, y + c * 0.14);
                    g.lineTo(x + c * k, y + c * 0.86);
                }
            } else if (m === "clay") {
                g.moveTo(x + c * 0.2, y + c * 0.62);
                g.quadraticCurveTo(x + c * 0.5, y + c * 0.42, x + c * 0.8, y + c * 0.62);
            } else if (m === "slate") {
                g.moveTo(x + c * 0.15, y + c * 0.7);
                g.lineTo(x + c * 0.55, y + c * 0.5);
                g.lineTo(x + c * 0.85, y + c * 0.25);
            } else {
                g.arc(x + c / 2, y + c / 2, c * 0.2, 0, Math.PI * 2);
            }
            g.stroke();
        }

        function plant(g: var, n: var, c: real, ground: real): void {
            const x = (n.x + 0.5) * c;
            g.lineWidth = Math.max(1, c * 0.09);
            for (let i = 0; i < n.left; i++) {
                const at = x + (i - 2) * c * 0.24;
                if (n.kind === "reed") {
                    g.strokeStyle = "#8fa35a";
                    g.beginPath();
                    g.moveTo(at, ground);
                    g.quadraticCurveTo(at, ground - c * 0.8, at + (i - 2) * c * 0.1, ground - c * (1.2 + i % 2 * 0.3));
                    g.stroke();
                } else if (n.kind === "berry") {
                    g.fillStyle = "#5f8a62";
                    g.beginPath();
                    g.arc(at, ground - c * 0.3, c * 0.3, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#c4527a";
                    g.beginPath();
                    g.arc(at, ground - c * (0.35 + i % 2 * 0.2), c * 0.1, 0, Math.PI * 2);
                    g.fill();
                } else {
                    g.fillStyle = land.tints[n.kind][i % 2];
                    g.beginPath();
                    if (n.kind === "clay") {
                        g.arc(at, ground, c * (0.3 + i % 2 * 0.12), Math.PI, 0);
                    } else {
                        g.moveTo(at - c * 0.2, ground);
                        g.lineTo(at + (i - 2) * c * 0.05, ground - c * (0.6 + i % 3 * 0.2));
                        g.lineTo(at + c * 0.2, ground);
                    }
                    g.closePath();
                    g.fill();
                }
            }
        }

        anchors.fill: parent
        onPaint: {
            const g = getContext("2d");
            g.clearRect(0, 0, width, height);
            const w = Companions.world;
            const p = w === null ? undefined : w.places[win.place];
            if (p === undefined)
                return;
            const c = win.cell;
            for (const n of p.nodes)
                land.plant(g, n, c, height);
            for (const j of p.projects) {
                if (j.state !== "active")
                    continue;
                g.fillStyle = Qt.rgba(1, 1, 1, 0.1);
                for (const q of j.cells) {
                    if (p.blocks[q.x + "," + q.y] === undefined) {
                        g.beginPath();
                        g.arc((q.x + 0.5) * c, height - (q.y + 0.5) * c, c * 0.12, 0, Math.PI * 2);
                        g.fill();
                    }
                }
            }
            for (const k of Object.keys(p.blocks)) {
                const at = k.split(",");
                land.block(g, Number(at[0]) * c, height - (Number(at[1]) + 1) * c, c, p.blocks[k]);
            }
        }
        onWidthChanged: requestPaint()
        onHeightChanged: requestPaint()
    }

    Repeater {
        model: 40

        delegate: Rectangle {
            id: chip

            required property int index
            property var b: null
            readonly property real age: chip.b === null ? 0 : (Companions.frame, Companions.world.t + Companions.owed - chip.b.t)
            readonly property real drop: chip.b === null ? 0 : Math.max(0, chip.b.y + 1.5 * chip.age - 12 * chip.age * chip.age)

            visible: chip.b !== null
            x: chip.b === null ? 0 : (chip.b.x + chip.b.vx * Math.min(chip.age, 1)) * win.cell
            y: win.height - (chip.drop + 1) * win.cell
            width: win.cell
            height: win.cell
            radius: win.cell * 0.22
            rotation: chip.b === null ? 0 : chip.b.vx * 60 * Math.min(chip.age, 1)
            opacity: Math.max(0, Math.min(1, 2.4 - chip.age))
            color: chip.b === null ? "transparent" : land.tints[chip.b.m][0]

            Connections {
                target: Companions

                function onStampChanged() {
                    const list = Companions.world === null ? [] : Companions.world.falls || [];
                    const b = list[chip.index];
                    chip.b = b !== undefined && b.place === win.place ? b : null;
                }
            }
        }
    }

    Repeater {
        model: Companions.cast.length

        delegate: Figure {
            who: Companions.cast[index]
            place: win.place
            cell: win.cell
            ground: win.height
        }
    }
}
