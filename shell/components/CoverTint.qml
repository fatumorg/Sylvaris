import QtQuick
import QtQuick.Effects
import qs.services

MultiEffect {
    property string mode: "off"
    property color tone: Theme.accent

    saturation: mode === "mono" ? -1 : -0.3
    colorization: mode === "tint" ? 0.6 : 0
    colorizationColor: tone
}
