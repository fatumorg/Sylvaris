import QtQuick
import SylStack
import qs.services

Scope {
    id: root

    readonly property bool wanted: false
    readonly property bool windowed: true
    property var screenInfo: null

    signal opened

    function open(): void {
        Ipc.run(["settings", "open", "companions"]);
    }

    function close(): void {
    }

    function toggle(): void {
        root.open();
    }

    function toggleOn(screen: var): void {
        root.open();
    }

    function state(): var {
        return Companions.state();
    }

    Variants {
        model: Companions.screens

        delegate: CompanionsWindow {}
    }

    Variants {
        model: Companions.screens

        delegate: CompanionsLand {}
    }
}
