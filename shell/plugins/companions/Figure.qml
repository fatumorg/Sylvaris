import QtQuick
import QtQuick.Shapes
import qs.services
import qs.components

Item {
    id: fig

    required property int index
    property var who: null
    property string place: ""
    property real cell: 24
    property real big: 36
    property var origin: null
    property real wide: 0
    property real deep: 0
    readonly property real u: fig.big
    readonly property real thick: Math.max(2.5, fig.u * 0.125)
    readonly property var sheet: fig.who && fig.who.sheet ? fig.who.sheet : null
    readonly property color ink: fig.who ? Qt.darker(fig.who.body, 1.5) : "black"
    readonly property color far: fig.who ? Qt.darker(fig.who.body, 1.22) : "gray"
    readonly property var instead: ({
            down: "fall",
            out: "sleep",
            trip: "fall",
            hang: "held",
            rise: "sit",
            laugh: "cheer"
        })
    property var q: []
    property real turn: 1
    property bool tool: false
    property string mode: "stand"
    property real clock: 0
    property string emote: ""
    property bool ladder: false
    property bool shelf: false
    property real high: 0
    property string load: ""
    property real burst: 0
    property real burstX: 0

    function sync(): void {
        const w = Companions.world;
        const f = w === null || !fig.who ? undefined : w.folk.find(o => o.id === fig.who.id);
        const r = f === undefined ? undefined : Companions.rigs[f.id];
        const home = f !== undefined && f.place === fig.place;
        const m = f === undefined ? undefined : Companions.map[f.place];
        const own = Companions.map[fig.place];
        const near = home || r !== undefined && m !== undefined && own !== undefined && (f.air || f.held || Math.abs(m.y + m.ground - own.y - own.ground) < 2);
        const x = r === undefined ? 0 : r.x - fig.origin.x;
        const y = r === undefined ? 0 : r.y - fig.origin.y;
        const seen = r !== undefined && near && x > -2 * fig.u && x < fig.wide + 2 * fig.u && y > -2 * fig.u && y < fig.deep + 3 * fig.u;
        fig.opacity = seen ? 1 : 0;
        fig.visible = seen || hand.pressed;
        if (!fig.visible || r === undefined)
            return;
        fig.x = x - fig.width / 2;
        fig.y = y - fig.height;
        fig.clock = Math.max(0, w.t + Companions.owed - f.since);
        if (f.pose !== fig.mode && (f.pose === "down" || f.pose === "out" || f.pose === "land" && fig.mode === "fall")) {
            fig.burst = w.t;
            fig.burstX = x;
        }
        fig.mode = f.pose;
        fig.q = r.q.map(p => [p[0] - r.x + fig.width / 2, p[1] - r.y + fig.height]);
        fig.turn = r.limp ? r.face : r.turn;
        fig.tool = r.tool;
        fig.emote = f.emote;
        fig.shelf = f.on !== null && f.on.edge === "perch";
        fig.ladder = f.ladder;
        fig.high = f.y;
        fig.load = f.plan.length === 0 ? "" : f.pose === "lay" ? f.plan[0].m || "" : f.plan[0].do === "hand" ? Object.keys(f.bag).find(m => f.bag[m] > 0) || "" : "";
    }

    width: fig.u * 1.6
    height: fig.u * 2.4
    Accessible.ignored: true

    Connections {
        target: Companions

        function onFrameChanged() {
            fig.sync();
        }

        function onBuiltChanged() {
            fig.sync();
        }
    }

    component Bone: Rectangle {
        id: bone

        property int from: 0
        property int to: 1
        readonly property var a: fig.q[bone.from] || [0, 0]
        readonly property var b: fig.q[bone.to] || [0, 0]
        readonly property real dx: bone.b[0] - bone.a[0]
        readonly property real dy: bone.b[1] - bone.a[1]

        x: bone.a[0] - bone.height / 2
        y: bone.a[1] - bone.height / 2
        width: Math.hypot(bone.dx, bone.dy) + bone.height
        height: fig.thick
        radius: height / 2
        color: fig.who ? fig.who.body : "gray"
        antialiasing: true
        transform: Rotation {
            origin.x: bone.height / 2
            origin.y: bone.height / 2
            angle: Math.atan2(bone.dy, bone.dx) * 57.29578
        }
    }

    Repeater {
        model: 7

        Rectangle {
            required property int index
            readonly property real age: fig.burst === 0 ? 9 : (Companions.frame, Companions.world.t + Companions.owed - fig.burst)
            readonly property real side: (index - 3) / 3

            visible: age < 0.6
            width: fig.u * (0.12 + 0.3 * Math.min(1, age * 2)) * (1 - Math.abs(side) * 0.35)
            height: width
            radius: width / 2
            x: fig.burstX - fig.x + side * fig.u * (0.3 + 1.3 * Math.min(1, age * 2.4)) - width / 2
            y: fig.height - height * 0.6 - fig.u * 0.35 * age * (1 - Math.abs(side))
            color: "#cfc4b0"
            opacity: Math.max(0, 0.55 - age)
        }
    }

    Column {
        visible: fig.ladder
        anchors.horizontalCenter: parent.horizontalCenter
        y: parent.height - fig.u * 0.6
        spacing: fig.u * 0.28

        Repeater {
            model: fig.ladder ? Math.min(80, Math.ceil((fig.high * fig.cell / fig.u + 0.6) / 0.36)) : 0

            Rectangle {
                width: fig.u * 0.62
                height: Math.max(1.5, fig.u * 0.08)
                radius: height / 2
                color: "#a78b5f"
            }
        }
    }

    Item {
        anchors.fill: parent
        visible: fig.sheet !== null
        clip: true

        Image {
            readonly property var strip: fig.sheet === null ? null : fig.sheet.poses[fig.mode] || fig.sheet.poses[fig.instead[fig.mode]] || fig.sheet.poses.stand
            readonly property real k: fig.sheet === null ? 1 : parent.height / fig.sheet.height
            source: fig.sheet === null || Companions.pack === null ? "" : "file://" + Companions.pack.dir + "/" + fig.sheet.file
            asynchronous: true
            transformOrigin: Item.TopLeft
            scale: k
            x: strip === null ? 0 : (parent.width - fig.sheet.width * k) / 2 - (Math.floor(fig.clock * strip.fps) % strip.frames) * fig.sheet.width * k
            y: strip === null ? 0 : -strip.row * fig.sheet.height * k
        }

        transform: Scale {
            origin.x: fig.width / 2
            xScale: fig.turn < 0 ? -1 : 1
        }
    }

    Rectangle {
        visible: fig.shelf
        anchors.horizontalCenter: parent.horizontalCenter
        y: parent.height
        width: fig.u * 1.5
        height: Math.max(3, fig.u * 0.14)
        radius: height / 2
        color: "#a78b5f"
    }

    Item {
        id: body
        visible: fig.sheet === null && fig.q.length > 0
        anchors.fill: parent

        Bone {
            from: 1
            to: 3
            color: fig.far
        }

        Bone {
            from: 3
            to: 4
            color: fig.far
        }

        Bone {
            from: 0
            to: 9
            color: fig.far
        }

        Bone {
            from: 9
            to: 10
            color: fig.far
        }

        Bone {
            from: 0
            to: 7
        }

        Bone {
            from: 7
            to: 8
        }

        Bone {
            from: 0
            to: 1
        }

        Head {
            readonly property var neck: fig.q[1] || [0, 0]
            readonly property var crown: fig.q[2] || [0, -1]
            x: neck[0]
            y: neck[1]
            tip: Math.atan2(crown[0] - neck[0], neck[1] - crown[1]) * 57.29578
        }

        Item {
            id: grip
            readonly property var elbow: fig.q[5] || [0, 0]
            readonly property var palm: fig.q[6] || [0, 1]
            x: palm[0]
            y: palm[1]
            rotation: Math.atan2(palm[1] - elbow[1], palm[0] - elbow[0]) * 57.29578 - 90

            Rectangle {
                visible: fig.tool
                x: -width / 2
                y: -fig.u * 0.08
                width: fig.u * 0.1
                height: fig.u * 0.56
                radius: width / 2
                color: "#a78b5f"
                antialiasing: true

                Rectangle {
                    x: (parent.width - width) / 2
                    y: fig.u * 0.44
                    width: fig.u * 0.4
                    height: fig.u * 0.16
                    radius: height / 2
                    color: "#5d6874"
                    antialiasing: true
                }
            }

            Rectangle {
                visible: fig.load !== ""
                x: -width / 2
                width: fig.u * 0.44
                height: width
                radius: width * 0.22
                antialiasing: true
                color: fig.load === "reed" ? "#b9a55c" : fig.load === "clay" ? "#c98f6b" : fig.load === "slate" ? "#7d8894" : "#ffe7a0"
            }
        }

        Bone {
            from: 1
            to: 5
        }

        Bone {
            from: 5
            to: 6
        }
    }

    component Head: Item {
        id: head

        property real tip: 0
        transform: [
            Translate {
                y: -fig.u * 0.06
            },
            Scale {
                xScale: fig.turn
            },
            Rotation {
                angle: head.tip
            }
        ]
        readonly property string kind: fig.who ? fig.who.head : "sprout"
        readonly property color fill: fig.who ? fig.who.body : "gray"
        readonly property color trim: fig.who ? fig.who.trim : "white"

        Shape {
            scale: fig.u / 24
            transformOrigin: Item.TopLeft
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
                fillColor: head.kind === "lantern" ? head.trim : head.fill
                strokeColor: fig.ink
                strokeWidth: 1.4
                joinStyle: ShapePath.RoundJoin
                PathSvg {
                    path: ({
                            sprout: "M-7,-7 C-7,-14 7,-14 7,-7 C7,-1 -7,-1 -7,-7 Z",
                            bell: "M-9,-1 C-6,-3 -7,-14 0,-14 C7,-14 6,-3 9,-1 Z",
                            acorn: "M-6,-9 L6,-9 C6,-3 2,-1 0,0 C-2,-1 -6,-3 -6,-9 Z",
                            lantern: "M-5,-1 L-7,-10 L-4,-13 L4,-13 L7,-10 L5,-1 Z",
                            tufts: "M-7,-1 C-9,-6 -9,-11 -8,-17 L-3,-11 L3,-11 L8,-17 C9,-11 9,-6 7,-1 Z",
                            moth: "M-8,-6 C-8,-12 8,-12 8,-6 C8,0 -8,0 -8,-6 Z"
                        })[head.kind]
                }
            }

            ShapePath {
                fillColor: head.kind === "acorn" || head.kind === "sprout" ? head.trim : "transparent"
                strokeColor: fig.ink
                strokeWidth: 1.4
                capStyle: ShapePath.RoundCap
                PathSvg {
                    path: ({
                            sprout: "M0,-12 C-1,-16 -7,-17 -8,-20 C-3,-21 0,-18 0,-13 C1,-18 5,-19 8,-18 C7,-14 3,-13 0,-12 Z",
                            acorn: "M-8,-8 C-8,-15 8,-15 8,-8 Z M0,-13 L1,-17",
                            bell: "M-7,-4 L7,-4 M0,-14 L0,-17",
                            lantern: "M-3,-13 C-3,-18 3,-18 3,-13 M-6,-10 L6,-10",
                            tufts: "M-6,-12 L-5,-10 M6,-12 L5,-10",
                            moth: "M-3,-10 C-4,-15 -7,-16 -9,-15 M3,-10 C4,-15 7,-16 9,-15"
                        })[head.kind]
                }
            }
        }

        Repeater {
            model: 2

            Rectangle {
                required property int index
                readonly property bool shut: fig.mode === "sleep" || fig.mode === "out" || fig.mode === "laugh" || fig.mode === "petted" || fig.clock % 4.3 < 0.12
                x: fig.u * (index === 0 ? 0 : 0.17)
                y: fig.u * (shut ? -0.24 : -0.3)
                width: Math.max(1.5, fig.u * 0.09)
                height: shut ? Math.max(1, fig.u * 0.04) : width * 1.5
                radius: width / 2
                color: head.kind === "lantern" ? fig.ink : head.trim
            }
        }
    }

    Glyph {
        visible: fig.emote !== ""
        anchors.horizontalCenter: parent.horizontalCenter
        y: -height - fig.u * (0.05 + 0.05 * Math.sin((Companions.frame, fig.clock) * 5))
        size: fig.u * 0.55
        color: fig.emote === "heart" ? "#e0688f" : fig.who ? fig.who.trim : "white"
        text: String.fromCodePoint(({
                heart: 0xF02D1,
                storm: 0xF0593,
                idea: 0xF0335,
                spark: 0xF04CE,
                sleep: 0xF04B2,
                dizzy: 0xF0453,
                alarm: 0xF0028,
                bonk: 0xF04CE
            })[fig.emote] || 0xF02D1)
    }

    MouseArea {
        id: hand

        property var trail: []
        property bool dragging: false
        property real fromX: 0
        property real stroke: 0
        property real strokeAt: 0
        property real lastX: 0
        property real fromY: 0

        function put(m: var): void {
            const at = hand.mapToItem(fig.parent, m.x, m.y);
            hand.trail = hand.trail.concat([
                {
                    x: at.x / fig.cell,
                    y: -at.y / fig.cell,
                    t: Date.now()
                }
            ]).slice(-5);
            if (!hand.dragging && Math.hypot(at.x - hand.fromX, at.y - hand.fromY) > 6) {
                hand.dragging = true;
                Companions.grab(fig.who.id);
            }
            if (hand.dragging)
                Companions.carry(fig.who.id, at.x + fig.origin.x, at.y + fig.origin.y);
        }

        function drop(): void {
            if (!hand.dragging)
                return;
            hand.dragging = false;
            const a = hand.trail[0];
            const b = hand.trail[hand.trail.length - 1];
            const dt = Math.max(0.03, (b.t - a.t) / 1000);
            const still = Date.now() - b.t > 120;
            Companions.release(fig.who.id, still ? 0 : (b.x - a.x) / dt, still ? 0 : (b.y - a.y) / dt);
        }

        anchors.fill: parent
        enabled: Companions.cfg.mouse
        preventStealing: true
        hoverEnabled: true
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        cursorShape: hand.dragging ? Qt.ClosedHandCursor : Qt.OpenHandCursor
        onDoubleClicked: m => {
            if (m.button === Qt.LeftButton)
                Companions.feed(fig.who.id);
        }
        onPressed: m => {
            if (m.button === Qt.RightButton) {
                Companions.hit(fig.who.id, m.x < fig.width / 2 ? 1 : -1);
                return;
            }
            const at = hand.mapToItem(fig.parent, m.x, m.y);
            hand.fromX = at.x;
            hand.fromY = at.y;
            hand.trail = [];
            hand.put(m);
        }
        onPositionChanged: m => {
            if (hand.pressedButtons & Qt.LeftButton) {
                hand.put(m);
                return;
            }
            const now = Date.now();
            if (now - hand.strokeAt > 700)
                hand.stroke = 0;
            else
                hand.stroke += Math.min(20, Math.abs(m.x - hand.lastX));
            hand.lastX = m.x;
            hand.strokeAt = now;
            if (hand.stroke > fig.u * 3.5) {
                hand.stroke = 0;
                Companions.pet(fig.who.id);
            }
        }
        onReleased: m => {
            if (m.button === Qt.RightButton)
                return;
            if (hand.dragging)
                hand.drop();
            else
                Companions.poke(fig.who.id);
        }
        onCanceled: hand.drop()
    }
}
