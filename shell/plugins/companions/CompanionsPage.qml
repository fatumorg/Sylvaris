import QtQuick
import SylStack
import qs
import qs.services
import qs.components
import qs.settings
import "../../lib/companions.mjs" as C
import "../../lib/companionsLore.mjs" as Lore

Column {
    id: page

    required property var host
    readonly property var cfg: Settings.values.companions
    readonly property var folk: {
        Companions.pulse;
        return Companions.world === null ? [] : C.summary(Companions.world).folk;
    }
    readonly property var yours: {
        Companions.pulse;
        return Companions.world === null ? [] : C.summary(Companions.world).yours;
    }
    readonly property string story: {
        Companions.pulse;
        return Companions.story();
    }

    spacing: 24

    Card {
        title: "Desktop Companions"
        note: Companions.packError !== "" ? Companions.packError : "Small folk who live along the bottom of your screen. They gather, build, make friends and fall out on their own. Everything they build is make-believe; they never touch your files."

        SettingRow {
            title: "How many live here"
            key: "companions.count"

            Stepper {
                value: page.cfg.count
                from: 1
                to: 8
                onStepped: v => Settings.set("companions.count", v)
            }
        }

        SettingRow {
            title: "Hide them all"
            key: "companions.hide"
            subtitle: "Folk and buildings vanish at once and life goes on unseen; give it a key in Shortcuts, Key bindings"

            Toggle {
                checked: Companions.hidden
                onToggled: v => Companions.hide(v)
            }
        }

        SettingRow {
            title: "Where they live"
            key: "companions.layer"
            subtitle: page.cfg.layer === "above" ? "In front of your windows; what they build stays behind" : "On the desktop, behind your windows"

            Segmented {
                width: 260
                options: [
                    {
                        key: "desktop",
                        label: "Desktop"
                    },
                    {
                        key: "above",
                        label: "Above"
                    }
                ]
                current: page.cfg.layer
                onPicked: key => Settings.set("companions.layer", key)
            }
        }

        SettingRow {
            title: "Companion size"
            key: "companions.cell"

            Stepper {
                value: page.cfg.cell
                from: 14
                to: 48
                step: 2
                suffix: " px"
                onStepped: v => Settings.set("companions.cell", v)
            }
        }

        SettingRow {
            title: "React to the mouse"
            key: "companions.mouse"
            subtitle: "Click to greet, stroke to pet, double-click to feed, right-click for a play fight, drag to pick up"

            Toggle {
                checked: page.cfg.mouse
                onToggled: v => Settings.set("companions.mouse", v)
            }
        }

        SettingRow {
            title: "Climb on windows"
            key: "companions.windows"
            subtitle: "They sit on your windows and stay where you put them; Hyprland and sway"

            Toggle {
                checked: page.cfg.windows
                onToggled: v => Settings.set("companions.windows", v)
            }
        }

        SettingRow {
            title: "Allow mischief"
            key: "companions.mischief"
            subtitle: "Now and then someone steals a block"

            Toggle {
                checked: page.cfg.mischief
                onToggled: v => Settings.set("companions.mischief", v)
            }
        }

        SettingRow {
            title: "Carry on while you are away"
            key: "companions.away"
            subtitle: "Plays out up to two missed hours at the next start"

            Toggle {
                checked: page.cfg.away
                onToggled: v => Settings.set("companions.away", v)
            }
        }

        SettingRow {
            title: "Character pack"
            key: "companions.pack"
            subtitle: "A folder in ~/.config/sylvaris/companions; empty for the built-in cast"

            TextBox {
                width: 220
                text: page.cfg.pack
                placeholder: "built-in"
                onAccepted: Settings.set("companions.pack", text.trim())
            }
        }

        SettingRow {
            title: "Only on these screens"
            key: "companions.screens"
            subtitle: "Output names, comma separated; empty for all"
            advanced: true

            TextBox {
                width: 260
                text: page.cfg.screens.join(", ")
                placeholder: "DP-1, HDMI-A-1"
                onAccepted: Settings.set("companions.screens", text.split(",").map(s => s.trim()).filter(s => s !== ""))
            }
        }

        SettingRow {
            title: "Only on these workspaces"
            key: "companions.workspaces"
            subtitle: "Names or numbers, comma separated; empty for all"
            advanced: true

            TextBox {
                width: 260
                text: page.cfg.workspaces.join(", ")
                placeholder: "1, 2"
                onAccepted: Settings.set("companions.workspaces", text.split(",").map(s => s.trim()).filter(s => s !== ""))
            }
        }

        SettingRow {
            title: "Frames per second"
            key: "companions.fps"
            advanced: true

            Stepper {
                value: page.cfg.fps
                from: 5
                to: 144
                step: 5
                onStepped: v => Settings.set("companions.fps", v)
            }
        }

        SettingRow {
            title: "World steps per second"
            key: "companions.rate"
            advanced: true
            last: true

            Stepper {
                value: page.cfg.rate
                from: 4
                to: 60
                step: 2
                onStepped: v => Settings.set("companions.rate", v)
            }
        }
    }

    Card {
        title: "Who lives here"

        Repeater {
            model: page.folk.length

            delegate: SettingRow {
                id: row
                title: row.f.name
                key: "companions.folk." + row.f.id
                required property int index
                readonly property var f: page.folk[row.index] || {
                    id: "",
                    name: "",
                    doing: "",
                    mood: 0,
                    friends: [],
                    curio: ""
                }
                subtitle: row.f.doing + " · " + (row.f.mood > 0.7 ? "happy" : row.f.mood > 0.4 ? "fine" : "gloomy") + (row.f.curio !== "" ? " · carrying " + row.f.curio : "") + (row.f.friends.length > 0 ? " · friends with " + row.f.friends.join(", ") : "")
                last: row.index === page.folk.length - 1
            }
        }
    }

    component Passage: Column {
        id: passage

        property string head: ""
        property string body: ""
        property string foot: ""

        width: parent.width
        spacing: 4

        Text {
            width: parent.width
            textFormat: Text.PlainText
            text: passage.head
            color: Theme.text
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.bodySize
            font.weight: Font.DemiBold
        }

        Text {
            width: parent.width
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            text: passage.body
            color: Theme.textDim
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.smallSize
        }

        Text {
            visible: passage.foot !== ""
            width: parent.width
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            text: passage.foot
            color: Theme.accent
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.smallSize
        }

        Item {
            width: 1
            height: 8
        }
    }

    Card {
        title: "Their stories"

        Repeater {
            model: Companions.cast

            delegate: Passage {
                required property var modelData
                readonly property var f: page.folk.find(o => o.id === modelData.id)
                head: modelData.name
                body: Lore.bio(modelData) || "Has never said where they come from."
                foot: f === undefined ? "" : Lore.deedsLine(f.deeds)
            }
        }
    }

    Card {
        title: "Old tales"
        note: "They tell each other these, mostly at night."

        Repeater {
            model: Lore.LEGENDS

            delegate: Passage {
                required property var modelData
                head: modelData.name.charAt(0).toUpperCase() + modelData.name.slice(1)
                body: modelData.text
            }
        }
    }

    Card {
        title: "History of this settlement"

        Text {
            width: parent.width
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            text: {
                Companions.pulse;
                return Companions.history();
            }
            color: Theme.textDim
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.smallSize
        }
    }

    Card {
        visible: page.yours.length > 0
        title: "What they have brought you"

        Text {
            width: parent.width
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            text: page.yours.join(", ")
            color: Theme.textDim
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.smallSize
        }
    }

    Card {
        title: "What happened lately"

        Text {
            width: parent.width
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            text: page.story === "" ? "Nothing yet. Give them a minute." : page.story
            color: Theme.textDim
            font.family: Tokens.fontUi
            font.pixelSize: Tokens.smallSize
        }
    }
}
