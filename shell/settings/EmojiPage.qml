import QtQuick
import qs
import qs.services
import qs.components

Column {
    id: root

    readonly property var cfg: Settings.shown.emoji

    spacing: 24

    Card {
        title: "Emoji"
        note: "Pick an emoji and it is typed into the window you were writing in. Bind a key to “sylvaris emoji toggle”. Emoji look the way your system emoji font draws them."

        Item {
            width: parent.width
            height: 64

            Glass {
                anchors.fill: parent
                radius: Tokens.radiusCard
                inner: true
            }

            Row {
                anchors.centerIn: parent
                spacing: 10

                Repeater {
                    model: ["😀", "❤️", "👍", "🎉", "🔥", "😂", "🙏", "✨"].slice(0, Math.max(1, Math.min(8, root.cfg.recent)))

                    delegate: Text {
                        required property string modelData
                        textFormat: Text.PlainText
                        text: modelData
                        font.pixelSize: 28
                    }
                }
            }
        }

        SettingRow {
            title: "Recent emoji to keep"
            key: "emoji.recent"
            subtitle: "Shown first when you open the picker; 0 turns the row off. Saved in ~/.local/state/sylvaris/emoji.json"
            last: true

            Stepper {
                value: root.cfg.recent
                from: 0
                to: 64
                step: 4
                onStepped: v => Settings.put("emoji.recent", v)
            }
        }
    }
}
