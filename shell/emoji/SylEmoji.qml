import QtQuick
import SylStack
import qs
import qs.services
import qs.components
import "../lib/emoji.mjs" as E
import "../lib/emojiData.mjs" as D
import "../lib/icons.mjs" as Icons

Popup {
    id: root

    readonly property var cfg: Settings.values.emoji
    readonly property string storePath: (Stack.env("XDG_STATE_HOME") || Stack.env("HOME") + "/.local/state") + "/sylvaris/emoji.json"
    readonly property int columns: 9
    readonly property var tabs: (root.recent.length > 0 && root.cfg.recent > 0 ? [
            {
                key: -1,
                icon: "🕘",
                name: "Recent"
            }
        ] : []).concat(D.GROUPS.map((name, i) => ({
                key: i,
                icon: D.EMOJI.find(e => e[2] === i)[0],
                name: name
            })))
    property var recent: []
    property string query: ""
    property int tab: 0
    property int selected: 0
    property string pending: ""
    property string typed: ""
    property int tries: 0
    readonly property var shownList: root.query.trim() !== "" ? E.search(D.EMOJI, root.query) : root.tabKey === -1 ? root.recent.map(c => D.EMOJI.find(e => e[0] === c) || [c, "", -1]) : E.inGroup(D.EMOJI, root.tabKey)
    readonly property int tabKey: root.tabs.length === 0 ? 0 : root.tabs[Math.min(root.tab, root.tabs.length - 1)].key

    namespace: "sylemoji"
    corner: root.local.placement.emoji
    panelWidth: Tokens.clipWidth
    panelHeight: Tokens.clipHeight
    focusTarget: search

    function pick(c: string): void {
        if (!E.isEmoji(D.EMOJI, c))
            throw new Error("usage: emoji type <emoji>, one emoji from the picker's list");
        root.recent = E.pushRecent(root.recent, c, root.cfg.recent);
        if (!Demo.enabled)
            store.setText(JSON.stringify(root.recent));
        root.pending = c;
        root.tries = 0;
        root.close();
        typeLater.start();
    }

    function move(by: int): void {
        root.selected = Math.max(0, Math.min(root.shownList.length - 1, root.selected + by));
        grid.positionViewAtIndex(root.selected, GridView.Contain);
    }

    function state(): var {
        return {
            open: root.shown,
            query: root.query,
            tab: root.tabs.length > 0 ? root.tabs[Math.min(root.tab, root.tabs.length - 1)].name : "",
            shown: root.shownList.length,
            recent: root.recent,
            typed: root.typed
        };
    }

    onOpened: {
        search.text = "";
        root.query = "";
        root.tab = 0;
        root.selected = 0;
        search.focusInput();
    }

    Timer {
        id: typeLater
        interval: 60
        onTriggered: {
            if (grid.Window.active && root.tries < 15) {
                root.tries++;
                typeLater.start();
                return;
            }
            const c = root.pending;
            root.pending = "";
            root.typed = c;
            if (Demo.enabled || c === "")
                return;
            if (!VirtualInput.available || !VirtualInput.type(c))
                Stack.execDetached(["sh", "-c", "printf %s \"$1\" | wtype -", "sh", c]);
        }
    }

    Process {
        running: !Demo.enabled
        command: ["sh", "-c", "umask 077; mkdir -p \"$(dirname \"$0\")\" && [ -e \"$0\" ] || : > \"$0\"; chmod 600 \"$0\"; exit 0", root.storePath]
    }

    FileView {
        id: store
        path: Demo.enabled ? "" : root.storePath
        printErrors: false
        atomicWrites: true
        onLoaded: {
            try {
                const saved = JSON.parse(text());
                if (root.recent.length === 0 && Array.isArray(saved))
                    root.recent = saved.filter(c => E.isEmoji(D.EMOJI, c)).slice(0, root.cfg.recent);
            } catch (e) {}
        }
    }

    Item {
        anchors.fill: parent
        anchors.margins: 20
        focus: true

        Keys.onPressed: event => {
            if (event.key === Qt.Key_Right)
                root.move(1);
            else if (event.key === Qt.Key_Left)
                root.move(-1);
            else if (event.key === Qt.Key_Down)
                root.move(root.columns);
            else if (event.key === Qt.Key_Up)
                root.move(-root.columns);
            else if (event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
                root.tab = (root.tab + (event.key === Qt.Key_Tab ? 1 : root.tabs.length - 1)) % root.tabs.length;
                root.selected = 0;
            } else if ((event.key === Qt.Key_Return || event.key === Qt.Key_Enter) && root.shownList[root.selected])
                root.pick(root.shownList[root.selected][0]);
            else
                return;
            event.accepted = true;
        }

        Row {
            id: head
            width: parent.width
            height: 30
            spacing: 10

            Glyph {
                anchors.verticalCenter: parent.verticalCenter
                text: Icons.GLYPHS.emoji
                size: 20
                color: Theme.accent
            }

            Text {
                textFormat: Text.PlainText
                anchors.verticalCenter: parent.verticalCenter
                text: "Emoji"
                color: Theme.text
                font.family: Tokens.fontDisplay
                font.pixelSize: Tokens.titleSize
                font.weight: Tokens.titleWeight
            }

            Text {
                textFormat: Text.PlainText
                anchors.verticalCenter: parent.verticalCenter
                text: root.shownList[root.selected] ? root.shownList[root.selected][1] : ""
                color: Theme.textDim
                font.family: Tokens.fontUi
                font.pixelSize: Tokens.smallSize
            }
        }

        TextBox {
            id: search
            anchors.top: head.bottom
            anchors.topMargin: 14
            width: parent.width
            placeholder: "Search emoji…"
            onTextChanged: {
                root.query = search.text;
                root.selected = 0;
            }
            Keys.forwardTo: [parent]
        }

        Text {
            textFormat: Text.PlainText
            anchors.centerIn: grid
            visible: root.shownList.length === 0
            text: "Nothing matches."
            color: Theme.textDim
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.bodySize
        }

        GridView {
            id: grid
            anchors.top: search.bottom
            anchors.topMargin: 12
            anchors.bottom: tabRow.top
            anchors.bottomMargin: 10
            width: parent.width
            clip: true
            cellWidth: Math.floor(width / root.columns)
            cellHeight: cellWidth
            boundsBehavior: Flickable.StopAtBounds
            model: root.shownList.length

            delegate: Item {
                id: cell
                required property int index
                readonly property var entry: root.shownList[cell.index] || ["", "", -1]
                readonly property bool picked: cell.index === root.selected
                width: grid.cellWidth
                height: grid.cellHeight

                Glass {
                    anchors.fill: parent
                    anchors.margins: 2
                    radius: Tokens.radiusRow
                    inner: true
                    visible: cell.picked || cellArea.containsMouse
                    lit: cell.picked
                    hot: cellArea.containsMouse
                }

                Text {
                    textFormat: Text.PlainText
                    anchors.centerIn: parent
                    text: cell.entry[0]
                    font.pixelSize: Math.round(grid.cellHeight * 0.58)
                    scale: cellArea.pressed ? 0.86 : 1
                    Behavior on scale {
                        NumberAnimation {
                            duration: Tokens.ms(90)
                        }
                    }
                }

                MouseArea {
                    id: cellArea
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onPositionChanged: root.selected = cell.index
                    onClicked: root.pick(cell.entry[0])
                }
            }
        }

        Row {
            id: tabRow
            anchors.bottom: parent.bottom
            anchors.horizontalCenter: parent.horizontalCenter
            height: 40
            spacing: 4

            Repeater {
                model: root.tabs.length

                delegate: Item {
                    id: tabCell
                    required property int index
                    readonly property bool current: root.query.trim() === "" && Math.min(root.tab, root.tabs.length - 1) === tabCell.index
                    width: 44
                    height: 40

                    Glass {
                        anchors.fill: parent
                        radius: Tokens.radiusRow
                        inner: true
                        visible: tabCell.current || tabArea.containsMouse
                        lit: tabCell.current
                        hot: tabArea.containsMouse
                    }

                    Text {
                        textFormat: Text.PlainText
                        anchors.centerIn: parent
                        text: root.tabs[tabCell.index] ? root.tabs[tabCell.index].icon : ""
                        font.pixelSize: 20
                        opacity: tabCell.current || tabArea.containsMouse ? 1 : 0.6
                    }

                    MouseArea {
                        id: tabArea
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            search.text = "";
                            root.tab = tabCell.index;
                            root.selected = 0;
                            search.focusInput();
                        }
                    }
                }
            }
        }
    }
}
