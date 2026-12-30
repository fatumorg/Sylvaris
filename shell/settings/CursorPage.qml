import QtQuick
import qs
import qs.services
import qs.components
import "../lib/cursor.mjs" as C
import "../lib/icons.mjs" as Icons

Column {
    id: root

    property bool shown: true
    property bool header: false
    readonly property var cfg: Settings.shown.cursor
    readonly property bool effects: Compositor.can("cursorEffects")
    readonly property var preview: Cursors.current
    readonly property var tiles: [
        {
            name: "",
            label: "System",
            shapes: [],
            imported: false
        }
    ].concat(Cursors.themes)
    property string picking: ""

    function hsl(key: string, part: int, v: real): void {
        const c = Qt.color(root.cfg[key]);
        const h = part === 0 ? v : Math.max(0, c.hslHue);
        const s = part === 1 ? v : c.hslSaturation;
        const l = part === 2 ? v : c.hslLightness;
        Settings.put("cursor." + key, Qt.hsla(Math.min(h, 0.999), s, l, 1).toString());
    }

    spacing: 18
    onShownChanged: Cursors.watching = root.shown
    Component.onCompleted: Cursors.watching = root.shown
    Component.onDestruction: Cursors.watching = false

    Row {
        visible: root.header
        spacing: 10

        Glyph {
            anchors.verticalCenter: parent.verticalCenter
            text: Icons.GLYPHS.cursor
            size: 22
            color: Theme.accent
        }

        Text {
            textFormat: Text.PlainText
            anchors.verticalCenter: parent.verticalCenter
            text: "Cursor"
            color: Theme.text
            font.family: Tokens.fontDisplay
            font.pixelSize: Tokens.titleSize
            font.weight: Tokens.titleWeight
        }
    }

    Card {
        title: "Preview"
        note: !Cursors.enabled ? "SylCursor is off; turn it on in General." : Cursors.error !== "" ? Cursors.error : Cursors.notice !== "" ? Cursors.notice : Compositor.can("cursor") ? "Shown at its real size." : "Your compositor sets its own cursor, so changes reach only apps you open from now on."

        Item {
            id: strip
            readonly property int cell: Math.max(44, Cursors.size + 14)

            width: parent.width
            height: Cursors.size + 24

            Row {
                anchors.centerIn: parent

                Repeater {
                    model: root.preview === null ? [] : root.preview.shapes.slice(0, Math.max(1, Math.floor(strip.width / strip.cell)))

                    delegate: Item {
                        id: shape
                        required property var modelData
                        width: strip.cell
                        height: strip.height

                        Image {
                            anchors.centerIn: parent
                            width: Cursors.size * shape.modelData.width
                            height: Cursors.size * shape.modelData.height
                            source: "file://" + shape.modelData.file
                            smooth: true
                            mipmap: true
                            asynchronous: true
                        }
                    }
                }
            }

            Text {
                textFormat: Text.PlainText
                anchors.centerIn: parent
                visible: root.preview === null
                text: Cursors.loaded || Demo.enabled ? "No cursor themes found" : "Looking for cursor themes…"
                color: Theme.textDim
                font.family: Tokens.fontUi
                font.pixelSize: Tokens.smallSize
            }
        }

        SettingRow {
            title: "Cursor size"
            key: "cursor.size"
            subtitle: C.sizeOf(Settings.shown) === 0 ? "Left as your system sets it" : ""
            last: true

            Slider {
                width: 260
                value: (Cursors.size - C.SMALLEST) / (C.LARGEST - C.SMALLEST)
                label: Cursors.size + " px"
                onMoved: v => Cursors.resize(String(Math.round((C.SMALLEST + v * (C.LARGEST - C.SMALLEST)) / 2) * 2))
            }
        }
    }

    Card {
        title: "Colours"

        SettingRow {
            title: "Cursor colours"
            key: "cursor.colors"
            subtitle: root.cfg.colors === "theme" ? "Takes the accent of your Sylvaris theme and changes with it" : root.cfg.colors === "custom" ? "Click a swatch to mix a colour" : "As the theme was drawn"
            last: root.cfg.colors !== "custom"

            Segmented {
                width: 260
                options: [
                    {
                        key: "original",
                        label: "Original"
                    },
                    {
                        key: "theme",
                        label: "Theme"
                    },
                    {
                        key: "custom",
                        label: "Custom"
                    }
                ]
                current: root.cfg.colors
                onPicked: key => Settings.put("cursor.colors", key)
            }
        }

        Repeater {
            model: root.cfg.colors === "custom" ? ["fill", "outline"] : []

            delegate: Column {
                id: entry
                required property string modelData
                required property int index
                readonly property color shade: root.cfg[entry.modelData]
                readonly property bool open: root.picking === entry.modelData

                width: parent.width

                SettingRow {
                    title: entry.index === 0 ? "Fill" : "Outline"
                    key: "cursor." + entry.modelData
                    last: entry.index === 1 && !entry.open

                    Row {
                        spacing: 10

                        Rectangle {
                            anchors.verticalCenter: parent.verticalCenter
                            width: 34
                            height: 34
                            radius: height / 2
                            color: entry.shade
                            border.width: entry.open || activeFocus ? 2 : 1
                            border.color: entry.open || activeFocus ? Theme.accent : Theme.lineStrong
                            activeFocusOnTab: true
                            Keys.onReturnPressed: root.picking = entry.open ? "" : entry.modelData
                            Keys.onSpacePressed: root.picking = entry.open ? "" : entry.modelData

                            HoverHandler {
                                cursorShape: Qt.PointingHandCursor
                            }

                            TapHandler {
                                onTapped: root.picking = entry.open ? "" : entry.modelData
                            }
                        }

                        TextBox {
                            width: 120
                            text: root.cfg[entry.modelData]
                            placeholder: "#5fb3a1"
                            onAccepted: Settings.put("cursor." + entry.modelData, text.trim())
                        }
                    }
                }

                Repeater {
                    model: entry.open ? ["Hue", "Saturation", "Lightness"] : []

                    delegate: SettingRow {
                        id: mix
                        required property string modelData
                        required property int index
                        readonly property real amount: mix.index === 0 ? Math.max(0, entry.shade.hslHue) : mix.index === 1 ? entry.shade.hslSaturation : entry.shade.hslLightness

                        title: mix.modelData
                        key: "cursor.colors"
                        last: entry.index === 1 && mix.index === 2

                        Slider {
                            width: 260
                            value: mix.amount
                            label: mix.index === 0 ? Math.round(mix.amount * 360) + "°" : Math.round(mix.amount * 100) + "%"
                            onMoved: v => root.hsl(entry.modelData, mix.index, v)
                        }
                    }
                }
            }
        }
    }

    Card {
        title: "Theme"

        SettingRow {
            title: "Cursor theme"
            key: "cursor.theme"
            subtitle: root.preview !== null ? root.preview.label : ""
            last: true
        }

        Grid {
            id: grid
            readonly property int across: Math.max(2, Math.floor((grid.width + grid.spacing) / 160))
            readonly property real cell: (grid.width - grid.spacing * (grid.across - 1)) / grid.across

            width: parent.width
            columns: grid.across
            spacing: 10

            Repeater {
                model: root.tiles

                delegate: Rectangle {
                    id: tile
                    required property var modelData
                    readonly property bool lit: root.cfg.theme === tile.modelData.name

                    function choose(): void {
                        Cursors.pick(tile.modelData.name);
                    }

                    width: grid.cell
                    height: 92
                    radius: Tokens.radiusRow
                    color: tap.pressed ? Theme.tintStrong : tile.lit ? Theme.tintMid : over.hovered ? Theme.tintMid : Theme.tintSoft
                    border.width: tile.lit || tile.activeFocus ? 2 : 1
                    border.color: tile.lit || tile.activeFocus ? Theme.accent : Theme.cardLine
                    activeFocusOnTab: true
                    Accessible.role: Accessible.RadioButton
                    Accessible.name: tile.modelData.label
                    Accessible.checked: tile.lit
                    Keys.onReturnPressed: tile.choose()
                    Keys.onSpacePressed: tile.choose()

                    Row {
                        anchors.horizontalCenter: parent.horizontalCenter
                        y: 16
                        spacing: 14

                        Repeater {
                            model: tile.modelData.shapes.slice(0, 2)

                            delegate: Image {
                                required property var modelData
                                width: 32 * modelData.width
                                height: 32 * modelData.height
                                source: "file://" + modelData.file
                                mipmap: true
                                asynchronous: true
                            }
                        }

                        Glyph {
                            visible: tile.modelData.name === ""
                            text: Icons.GLYPHS.cursor
                            size: 28
                            color: Theme.textSoft
                        }
                    }

                    Text {
                        textFormat: Text.PlainText
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.bottom: parent.bottom
                        anchors.margins: 10
                        text: tile.modelData.label
                        horizontalAlignment: Text.AlignHCenter
                        elide: Text.ElideMiddle
                        color: tile.lit ? Theme.text : Theme.textSoft
                        font.family: Tokens.fontUi
                        font.pixelSize: Tokens.tinySize
                    }

                    HoverHandler {
                        id: over
                        cursorShape: Qt.PointingHandCursor
                    }

                    TapHandler {
                        id: tap
                        onTapped: tile.choose()
                    }

                    Glyph {
                        anchors.right: parent.right
                        anchors.top: parent.top
                        anchors.margins: 8
                        visible: tile.modelData.imported && over.hovered
                        text: Icons.GLYPHS.close
                        size: 16
                        color: bin.hovered ? Theme.danger : Theme.textDim

                        HoverHandler {
                            id: bin
                        }

                        TapHandler {
                            gesturePolicy: TapHandler.ReleaseWithinBounds
                            onTapped: Cursors.forget(tile.modelData.name)
                        }
                    }
                }
            }
        }

        Item {
            width: 1
            height: 12
        }
    }

    Card {
        title: "Effects"

        SettingRow {
            title: "Shake to find"
            key: "cursor.shake"
            subtitle: root.effects ? "Shake the mouse and the cursor grows until you stop" : "Needs Hyprland"
            enabled: root.effects
            opacity: enabled ? 1 : 0.5

            Toggle {
                checked: root.cfg.shake
                onToggled: v => Settings.put("cursor.shake", v)
            }
        }

        SettingRow {
            title: "Click ripple"
            key: "cursor.ripple"
            subtitle: root.effects ? "A ring spreads from each left click, except in fullscreen" : "Needs Hyprland"
            last: true
            enabled: root.effects
            opacity: enabled ? 1 : 0.5

            Toggle {
                checked: root.cfg.ripple
                onToggled: v => Settings.put("cursor.ripple", v)
            }
        }
    }

    Card {
        title: "Add cursors"
        note: "A cursor theme or a Windows cursor pack: an archive, a folder, or a .cur or .ani file. In SylFiles, right-click one and pick “Add to SylCursor”."

        SettingRow {
            title: "Add cursors"
            key: "cursor.add"
            last: true

            Row {
                spacing: 8

                TextBox {
                    id: path
                    width: 220
                    placeholder: "~/Downloads/cursors.tar.gz"
                    onAccepted: add.clicked()
                }

                RowButton {
                    id: add
                    anchors.verticalCenter: parent.verticalCenter
                    enabled: path.text.trim() !== "" && !Cursors.busy
                    opacity: enabled ? 1 : 0.5
                    label: Cursors.busy ? "Working…" : "Add"
                    onClicked: {
                        if (path.text.trim() === "")
                            return;
                        Cursors.bring(path.text);
                        path.text = "";
                    }
                }
            }
        }
    }
}
