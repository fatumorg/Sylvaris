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
    property bool fielded: false
    readonly property bool field: root.wanted && root.shown && InputMethod.active
    readonly property var shownList: root.query.trim() !== "" ? E.search(D.EMOJI, root.query) : root.tabKey === -1 ? root.recent.map(c => D.EMOJI.find(e => e[0] === c) || [c, "", -1]) : E.inGroup(D.EMOJI, root.tabKey)
    readonly property int tabKey: root.tabs.length === 0 ? 0 : root.tabs[Math.min(root.tab, root.tabs.length - 1)].key

    namespace: "sylemoji"
    corner: root.local.placement.emoji === "pointer" ? "top-center" : root.local.placement.emoji
    pointed: root.local.placement.emoji === "pointer"
    away: InputMethod.active
    panelWidth: Tokens.clipWidth
    panelHeight: Tokens.clipHeight
    focusTarget: floatBoard.item ? floatBoard.item.search : null

    function pick(c: string): void {
        if (!E.isEmoji(D.EMOJI, c))
            throw new Error("usage: emoji type <emoji>, one emoji from the picker's list");
        root.recent = E.pushRecent(root.recent, c, root.cfg.recent);
        if (!Demo.enabled)
            store.setText(JSON.stringify(root.recent));
        if (root.field && InputMethod.commit(c)) {
            root.typed = c;
            return;
        }
        root.pending = c;
        root.tries = 0;
        if (root.wanted)
            root.keyboard = false;
        typeLater.start();
    }

    function move(by: int): void {
        root.selected = Math.max(0, Math.min(root.shownList.length - 1, root.selected + by));
    }

    function key(name: string, text: string): bool {
        if (name === "Escape")
            root.close();
        else if (name === "Right")
            root.move(1);
        else if (name === "Left")
            root.move(-1);
        else if (name === "Down")
            root.move(root.columns);
        else if (name === "Up")
            root.move(-root.columns);
        else if (name === "Tab" || name === "ISO_Left_Tab") {
            root.query = "";
            root.tab = (root.tab + (name === "Tab" ? 1 : root.tabs.length - 1)) % root.tabs.length;
            root.selected = 0;
        } else if (name === "Return" || name === "KP_Enter") {
            if (root.shownList[root.selected])
                root.pick(root.shownList[root.selected][0]);
        } else if (name === "BackSpace") {
            root.query = Array.from(root.query).slice(0, -1).join("");
            root.selected = 0;
        } else if (text !== "") {
            root.query = (root.query + text).slice(0, 64);
            root.selected = 0;
        } else {
            return false;
        }
        return true;
    }

    function state(): var {
        return {
            open: root.shown,
            mode: !root.shown ? "" : root.field ? "field" : root.atPointer ? "pointer" : "corner",
            query: root.query,
            tab: root.tabs.length > 0 ? root.tabs[Math.min(root.tab, root.tabs.length - 1)].name : "",
            shown: root.shownList.length,
            recent: root.recent,
            typed: root.typed
        };
    }

    onOpened: {
        root.query = "";
        root.tab = 0;
        root.selected = 0;
        root.keyboard = true;
        root.fielded = root.field;
        if (floatBoard.item)
            floatBoard.item.search.focusInput();
    }

    onFieldChanged: {
        InputMethod.grabbing = root.field;
        if (root.field)
            root.fielded = true;
    }

    Connections {
        target: InputMethod

        function onActiveChanged() {
            if (!InputMethod.active && root.fielded && root.wanted)
                root.close();
        }

        function onKey(name: string, text: string) {
            if (root.field)
                root.key(name, text);
        }
    }

    Timer {
        id: typeLater
        interval: 60
        onTriggered: {
            if (floatBoard.Window.active && root.tries < 15) {
                root.tries++;
                typeLater.start();
                return;
            }
            const c = root.pending;
            root.pending = "";
            root.typed = c;
            if (!Demo.enabled && c !== "" && (!VirtualInput.available || !VirtualInput.type(c)))
                Stack.execDetached(["sh", "-c", "printf %s \"$1\" | wtype -", "sh", c]);
            if (root.wanted)
                root.keyboard = true;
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

    Component {
        id: board

        Item {
            id: boardItem

            property alias search: search

            focus: true

            Keys.onPressed: event => {
                const names = {
                    [Qt.Key_Right]: "Right",
                    [Qt.Key_Left]: "Left",
                    [Qt.Key_Down]: "Down",
                    [Qt.Key_Up]: "Up",
                    [Qt.Key_Tab]: "Tab",
                    [Qt.Key_Backtab]: "ISO_Left_Tab",
                    [Qt.Key_Return]: "Return",
                    [Qt.Key_Enter]: "KP_Enter"
                };
                if (names[event.key] !== undefined && root.key(names[event.key], ""))
                    event.accepted = true;
            }

            Connections {
                target: root

                function onSelectedChanged() {
                    grid.positionViewAtIndex(root.selected, GridView.Contain);
                }

                function onQueryChanged() {
                    if (search.text !== root.query)
                        search.text = root.query;
                }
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
                    if (root.query === search.text)
                        return;
                    root.query = search.text;
                    root.selected = 0;
                }
                Keys.forwardTo: [boardItem]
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
                                root.query = "";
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

    Loader {
        id: floatBoard
        anchors.fill: parent
        anchors.margins: 20
        focus: true
        sourceComponent: board
    }

    LazyLoader {
        active: root.live && InputMethod.active

        InputPopupWindow {
            id: fieldWin
            visible: true
            implicitWidth: Tokens.clipWidth
            implicitHeight: Tokens.clipHeight
            color: "transparent"
            BackgroundEffect.blurRegion: Resin.enabled ? fieldBlur : null

            Region {
                id: fieldBlur
                width: fieldWin.width
                height: fieldWin.height
                radius: Tokens.blur(Tokens.radiusPanel)
            }

            Item {
                anchors.fill: parent
                opacity: root.phase

                Glass {
                    role: "emoji"
                    anchors.fill: parent
                    radius: Tokens.radiusPanel
                    offColor: Theme.surface
                    offBorder: Theme.line
                }

                Loader {
                    anchors.fill: parent
                    anchors.margins: 20
                    sourceComponent: board
                }
            }
        }
    }
}
