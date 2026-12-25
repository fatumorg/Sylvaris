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
    readonly property real ground: Companions.feet[win.place] || win.height
    readonly property real big: win.cell * 1.5
    readonly property bool shown: Companions.world !== null && !Companions.hidden && !win.covered && win.atDesk
    property var hits: []

    function report(): void {
        if (win.width > 1 && win.height > 1)
            Companions.measure(win.place, win.width, win.height, win.cell);
    }

    function trace(): void {
        const w = Companions.world;
        if (w === null || !win.cfg.mouse) {
            if (win.hits.length > 0)
                win.hits = [];
            return;
        }
        const next = w.folk.map(f => f.place !== win.place || f.leap ? null : {
                x: Math.round(f.x * win.cell - 0.6 * win.big),
                y: Math.round(win.ground - f.y * win.cell - 2.4 * win.big)
            });
        if (JSON.stringify(next) !== JSON.stringify(win.hits))
            win.hits = next;
    }

    screen: win.modelData
    visible: win.shown
    anchors {
        left: true
        right: true
        top: true
        bottom: true
    }
    color: "transparent"
    exclusionMode: ExclusionMode.Ignore
    WlrLayershell.layer: win.cfg.layer === "above" ? WlrLayer.Top : WlrLayer.Bottom
    WlrLayershell.namespace: "sylcompanions"
    WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
    mask: Region {
        Region { x: win.hits[0] ? win.hits[0].x : 0; y: win.hits[0] ? win.hits[0].y : 0; width: win.hits[0] ? win.big * 1.2 : 0; height: win.hits[0] ? win.big * 2.4 : 0 }
        Region { x: win.hits[1] ? win.hits[1].x : 0; y: win.hits[1] ? win.hits[1].y : 0; width: win.hits[1] ? win.big * 1.2 : 0; height: win.hits[1] ? win.big * 2.4 : 0 }
        Region { x: win.hits[2] ? win.hits[2].x : 0; y: win.hits[2] ? win.hits[2].y : 0; width: win.hits[2] ? win.big * 1.2 : 0; height: win.hits[2] ? win.big * 2.4 : 0 }
        Region { x: win.hits[3] ? win.hits[3].x : 0; y: win.hits[3] ? win.hits[3].y : 0; width: win.hits[3] ? win.big * 1.2 : 0; height: win.hits[3] ? win.big * 2.4 : 0 }
        Region { x: win.hits[4] ? win.hits[4].x : 0; y: win.hits[4] ? win.hits[4].y : 0; width: win.hits[4] ? win.big * 1.2 : 0; height: win.hits[4] ? win.big * 2.4 : 0 }
        Region { x: win.hits[5] ? win.hits[5].x : 0; y: win.hits[5] ? win.hits[5].y : 0; width: win.hits[5] ? win.big * 1.2 : 0; height: win.hits[5] ? win.big * 2.4 : 0 }
        Region { x: win.hits[6] ? win.hits[6].x : 0; y: win.hits[6] ? win.hits[6].y : 0; width: win.hits[6] ? win.big * 1.2 : 0; height: win.hits[6] ? win.big * 2.4 : 0 }
        Region { x: win.hits[7] ? win.hits[7].x : 0; y: win.hits[7] ? win.hits[7].y : 0; width: win.hits[7] ? win.big * 1.2 : 0; height: win.hits[7] ? win.big * 2.4 : 0 }
    }

    onShownChanged: Companions.show(win.place, win.shown)
    onWidthChanged: win.report()
    onHeightChanged: win.report()
    onCellChanged: win.report()
    Component.onCompleted: {
        Companions.show(win.place, win.shown);
        win.report();
    }
    Component.onDestruction: Companions.show(win.place, false)

    Connections {
        target: Companions

        function onStampChanged() {
            win.trace();
        }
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
            y: win.ground - (chip.drop + 1) * win.cell
            width: win.cell
            height: win.cell
            radius: win.cell * 0.22
            rotation: chip.b === null ? 0 : chip.b.vx * 60 * Math.min(chip.age, 1)
            opacity: Math.max(0, Math.min(1, 2.4 - chip.age))
            color: chip.b === null ? "transparent" : ({ reed: "#b9a55c", clay: "#c98f6b", slate: "#7d8894", glim: "#ffe7a0" })[chip.b.m]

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
            big: win.big
            origin: win.modelData
            wide: win.width
            deep: win.height
        }
    }
}
