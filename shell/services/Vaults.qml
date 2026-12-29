pragma Singleton

import QtQuick
import SylStack
import "../lib/drives.mjs" as D

Singleton {
    id: root

    function lockAll(): void {
        if (!scan.running && !lock.running)
            scan.running = true;
    }

    Process {
        id: scan
        command: D.LSBLK
        stdout: StdioCollector {
            onStreamFinished: {
                const cmd = D.lockAllCommand(D.blockDrives(text));
                if (cmd.length === 0)
                    return;
                lock.command = cmd;
                lock.running = true;
            }
        }
    }

    Process {
        id: lock
        onExited: code => {
            if (code !== 0)
                Stack.execDetached(["notify-send", "-a", "Sylvaris", "-u", "critical", "-i", "dialog-password", "A vault is still open", "Something is using it. Close the files and apps on it, then lock it again."]);
        }
    }
}
