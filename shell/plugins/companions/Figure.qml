import QtQuick
import QtQuick.Shapes
import qs
import qs.services
import qs.components
import "../../lib/companionsPose.mjs" as P
import "../../lib/icons.mjs" as Icons

Item {
    id: fig

    required property int index
    property var who: null
    property string place: ""
    property real cell: 24
    property real big: 36
    property string speech: ""
    property bool shelf: false
    property real gaze: 0
    property real ground: 0
    readonly property var sheet: fig.who && fig.who.sheet ? fig.who.sheet : null
    readonly property color ink: fig.who ? Qt.darker(fig.who.body, 1.5) : "black"
    property var self: null
    property var p: P.pose("stand", 0, 0)
    property string mode: "stand"
    property real clock: 0
    property string emote: ""
    property bool ladder: false
    property real high: 0
    property int facing: 1
    property string load: ""
    readonly property real u: fig.big

    function sync(): void {
        const w = Companions.world;
        const f = w === null || !fig.who ? undefined : w.folk.find(o => o.id === fig.who.id);
        fig.visible = f !== undefined && f.place === fig.place;
        if (!fig.visible)
            return;
        const at = Companions.spot(f);
        fig.x = at.x * fig.cell - fig.width / 2;
        fig.y = fig.ground - at.y * fig.cell - fig.height;
        fig.clock = w.t + Companions.owed - f.since;
        fig.mode = f.pose;
        if (fig.sheet === null)
            fig.p = P.pose(f.pose, fig.clock, fig.index * 0.37);
        fig.facing = f.face;
        fig.emote = f.emote;
        fig.speech = f.say;
        fig.shelf = f.on !== null && f.on.edge === "perch";
        const you = Companions.pointer;
        const near = you !== null && you.place === fig.place && Math.hypot(you.x - at.x, you.y - at.y - 2.5) < 14 && ["stand", "look", "sit", "wave", "walk", "talk"].indexOf(f.pose) >= 0;
        const aim = near ? Math.max(-38, Math.min(38, -Math.atan2(you.y - at.y - 3, Math.max(1, Math.abs(you.x - at.x))) * 57.3)) : 0;
        fig.gaze += (aim - fig.gaze) * 0.25;
        fig.ladder = f.ladder;
        fig.high = at.y;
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

        property real long: 0.4
        property real turn: 0
        default property alias next: tip.data

        width: Math.max(2.5, fig.u * 0.115)
        height: fig.u * bone.long + width
        radius: width / 2
        color: fig.who ? fig.who.body : "gray"
        antialiasing: true
        transform: Rotation {
            origin.x: bone.width / 2
            origin.y: bone.width / 2
            angle: bone.turn
        }

        Item {
            id: tip
            y: bone.height - bone.width
            width: bone.width
            height: bone.width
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
            readonly property var strip: fig.sheet === null ? null : fig.sheet.poses[fig.mode] || fig.sheet.poses.stand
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
            xScale: fig.facing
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
        visible: fig.sheet === null
        anchors.fill: parent
        transform: Scale {
            origin.x: fig.width / 2
            origin.y: fig.height
            xScale: fig.facing * fig.p.wide
            yScale: fig.p.tall
        }

        Item {
            id: hip
            x: body.width / 2
            y: body.height - fig.u * (0.98 + fig.p.bob)

            Bone {
                x: -width / 2
                long: 0.42
                turn: -fig.p.legR

                Bone {
                    long: 0.42
                    turn: fig.p.shinR
                }
            }

            Bone {
                x: -width / 2
                long: 0.42
                turn: -fig.p.legL

                Bone {
                    long: 0.42
                    turn: fig.p.shinL
                }
            }

            Item {
                rotation: fig.p.lean
                transformOrigin: Item.TopLeft

                Bone {
                    x: -width / 2
                    y: -fig.u * 0.6
                    long: 0.33
                    turn: fig.p.armL

                    Bone {
                        long: 0.33
                        turn: fig.p.foreL
                    }
                }

                Rectangle {
                    x: -width / 2
                    y: -fig.u * 0.72
                    width: Math.max(2.5, fig.u * 0.115)
                    height: fig.u * 0.78
                    radius: width / 2
                    color: fig.who ? fig.who.body : "gray"
                    antialiasing: true
                }

                Bone {
                    x: -width / 2
                    y: -fig.u * 0.6
                    long: 0.33
                    turn: fig.p.armR

                    Bone {
                        long: 0.33
                        turn: fig.p.foreR

                        Rectangle {
                            visible: fig.p.tool
                            x: -fig.u * 0.04
                            width: fig.u * 0.1
                            height: fig.u * 0.5
                            radius: width / 2
                            color: "#a78b5f"

                            Rectangle {
                                x: -fig.u * 0.1
                                y: fig.u * 0.4
                                width: fig.u * 0.3
                                height: fig.u * 0.16
                                radius: height / 2
                                color: "#5d6874"
                            }
                        }

                        Rectangle {
                            visible: fig.load !== ""
                            x: -fig.u * 0.2
                            width: fig.u * 0.44
                            height: width
                            radius: width * 0.22
                            color: fig.load === "reed" ? "#b9a55c" : fig.load === "clay" ? "#c98f6b" : fig.load === "slate" ? "#7d8894" : "#ffe7a0"
                        }
                    }
                }

                Head {
                    y: -fig.u * 0.68
                    rotation: fig.p.nod + fig.gaze
                }
            }
        }
    }

    component Head: Item {
        id: head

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
                readonly property bool shut: fig.mode === "sleep" || fig.mode === "out" || fig.mode === "petted" || fig.clock % 4.3 < 0.12
                x: fig.u * (index === 0 ? -0.04 : 0.14)
                y: fig.u * (shut ? -0.24 : -0.3)
                width: Math.max(1.5, fig.u * 0.09)
                height: shut ? Math.max(1, fig.u * 0.04) : width * 1.5
                radius: width / 2
                color: head.kind === "lantern" ? fig.ink : head.trim
            }
        }
    }

    Rectangle {
        visible: fig.emote !== "" && fig.speech === ""
        anchors.horizontalCenter: parent.horizontalCenter
        y: -height - fig.u * 0.1
        width: fig.u * 0.8
        height: width
        radius: width / 2
        color: "#f7f1e3"
        border.width: 1
        border.color: fig.ink

        Glyph {
            anchors.centerIn: parent
            size: fig.u * 0.5
            color: fig.emote === "heart" ? "#c4527a" : fig.ink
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
    }

    Rectangle {
        id: bubble

        readonly property real over: bubble.width / 2 - (fig.x + fig.width / 2)
        readonly property real past: fig.x + fig.width / 2 + bubble.width / 2 - (fig.parent ? fig.parent.width : 0)

        visible: fig.speech !== ""
        x: fig.width / 2 - width / 2 + Math.max(0, over + 6) - Math.max(0, past + 6)
        y: -height - fig.u * 0.12
        width: line.implicitWidth + fig.u * 0.5
        height: line.implicitHeight + fig.u * 0.24
        radius: height / 2
        color: "#f7f1e3"
        border.width: 1
        border.color: fig.ink

        Text {
            id: line
            anchors.centerIn: parent
            textFormat: Text.PlainText
            text: fig.speech
            color: "#2c2722"
            font.family: Tokens.fontUi
            font.pixelSize: Math.max(12, fig.u * 0.36)
            font.weight: Font.DemiBold
        }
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
                    y: (fig.ground - at.y) / fig.cell,
                    t: Date.now()
                }
            ]).slice(-5);
            if (!hand.dragging && Math.hypot(at.x - hand.fromX, at.y - hand.fromY) > 6) {
                hand.dragging = true;
                Companions.grab(fig.who.id);
            }
            if (hand.dragging)
                Companions.carry(fig.who.id, at.x / fig.cell, (fig.ground - at.y) / fig.cell - 1.2);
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
