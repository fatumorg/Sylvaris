import QtQuick
import SylStack
import qs.services
import "../../lib/companions.mjs" as C

PanelWindow {
    id: win

    required property var modelData
    readonly property string place: win.modelData.name
    readonly property real cell: win.width / Math.max(1, Math.floor(win.modelData.width / Companions.cfg.cell))
    readonly property real ground: Companions.feet[win.place] || win.height

    screen: win.modelData
    visible: Companions.showing[win.place] === true
    anchors {
        left: true
        right: true
        top: true
        bottom: true
    }
    color: "transparent"
    exclusionMode: ExclusionMode.Ignore
    WlrLayershell.layer: WlrLayer.Bottom
    WlrLayershell.namespace: "sylcompanions-land"
    WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
    mask: Region {}

    Connections {
        target: Companions

        function onPulseChanged() {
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

        anchors.left: parent.left
        anchors.right: parent.right
        y: win.ground - height
        height: Math.ceil((C.ROWS + 1) * win.cell)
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
}
