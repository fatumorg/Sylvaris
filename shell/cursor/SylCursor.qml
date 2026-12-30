import QtQuick
import SylStack
import qs
import qs.services
import qs.components
import qs.settings
import "../lib/cursor.mjs" as C

Popup {
    id: root

    readonly property var cfg: Settings.values.cursor
    readonly property bool effects: Compositor.can("cursorEffects") && !Demo.enabled
    readonly property bool rippling: root.effects && root.cfg.ripple
    property var ring: null
    property real quietUntil: 0

    namespace: "sylcursor"
    corner: root.local.placement.cursor
    panelWidth: Tokens.accessWidth
    panelHeight: Tokens.accessHeight

    function state(): var {
        return Object.assign({
            open: root.shown,
            rippling: root.rippling,
            shaking: shaker.running,
            clicked: root.ring !== null ? [root.ring.x, root.ring.y] : null
        }, Cursors.state());
    }

    function listen(on: bool): void {
        const cmd = C.clickCommand(Compositor.name, Compositor.usingLua, on);
        if (cmd === null || !root.effects)
            return;
        root.quietUntil = Date.now() + 2000;
        Stack.execDetached(cmd);
    }

    onRipplingChanged: root.listen(root.rippling)
    Component.onDestruction: {
        if (root.rippling)
            root.listen(false);
    }

    Connections {
        target: Compositor.name === "hyprland" ? Hyprland : null
        ignoreUnknownSignals: true
        function onRawEvent(event) {
            if (event.name === "configreloaded" && Date.now() >= root.quietUntil) {
                root.quietUntil = Date.now() + 2000;
                Cursors.announce();
                if (root.rippling)
                    root.listen(true);
            }
            if (event.name !== "custom" || event.data !== C.CLICK || !root.rippling || Compositor.windows.some(w => w.active && w.fullscreen))
                return;
            Compositor.pointer(p => root.ring = p === null ? null : Object.assign({
                    serial: Date.now()
                }, p));
        }
    }

    Process {
        id: shaker
        running: root.effects && root.cfg.shake
        command: ["python3", "-I", Cursors.helper, "shake"]
        stdout: SplitParser {
            onRead: line => Cursors.big = line === "on"
        }
        onRunningChanged: {
            if (!shaker.running)
                Cursors.big = false;
        }
    }

    Variants {
        model: root.rippling ? Stack.screens : []

        delegate: PanelWindow {
            id: win

            required property var modelData
            readonly property var hit: root.ring !== null && root.ring.screen === win.modelData ? root.ring : null
            readonly property int span: 72

            screen: win.modelData
            visible: pulse.running
            anchors {
                top: true
                left: true
            }
            margins {
                top: win.hit !== null ? win.hit.y - win.span / 2 : 0
                left: win.hit !== null ? win.hit.x - win.span / 2 : 0
            }
            implicitWidth: win.span
            implicitHeight: win.span
            color: "transparent"
            mask: Region {}
            exclusionMode: ExclusionMode.Ignore
            WlrLayershell.layer: WlrLayer.Overlay
            WlrLayershell.namespace: "sylripple"

            onHitChanged: {
                if (win.hit !== null)
                    pulse.restart();
            }

            Rectangle {
                id: ring
                anchors.centerIn: parent
                width: win.span
                height: win.span
                radius: width / 2
                color: Qt.alpha(Theme.accent, 0.18)
                border.width: 2
                border.color: Theme.accent
                scale: 0
                opacity: 0
            }

            ParallelAnimation {
                id: pulse

                NumberAnimation {
                    target: ring
                    property: "scale"
                    from: 0.15
                    to: 1
                    duration: Tokens.ms(380)
                    easing.type: Easing.BezierSpline
                    easing.bezierCurve: Tokens.enterCurve
                }

                NumberAnimation {
                    target: ring
                    property: "opacity"
                    from: 0.9
                    to: 0
                    duration: Tokens.ms(380)
                    easing.type: Easing.BezierSpline
                    easing.bezierCurve: Tokens.exitCurve
                }
            }
        }
    }

    Flickable {
        anchors.fill: parent
        anchors.margins: 22
        contentHeight: page.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds

        CursorPage {
            id: page
            width: parent.width
            shown: root.live
            header: true
        }
    }
}
