#!/usr/bin/env python3
import json
import os
import signal
import socket
import struct
import sys
import time


def hypr_layout(monitors, clients, pointer):
    screens = {}
    names = {}
    for m in monitors:
        scale = m.get("scale") or 1
        w, h = m["width"] / scale, m["height"] / scale
        if m.get("transform", 0) % 2 == 1:
            w, h = h, w
        left, top, right, bottom = (m.get("reserved") or [0, 0, 0, 0])[:4]
        shown = {m["activeWorkspace"]["id"]}
        if m.get("specialWorkspace", {}).get("id"):
            shown.add(m["specialWorkspace"]["id"])
        names[m["id"]] = (m["name"], m["x"], m["y"], shown)
        screens[m["name"]] = {"x": m["x"], "y": m["y"], "w": round(w), "h": round(h), "bottom": bottom, "windows": []}
    for c in clients:
        home = names.get(c.get("monitor"))
        if home is None or not c.get("mapped") or c.get("hidden") or c.get("fullscreen"):
            continue
        if c["workspace"]["id"] not in home[3] and not c.get("pinned"):
            continue
        screens[home[0]]["windows"].append({"id": c["address"], "x": c["at"][0] - home[1], "y": c["at"][1] - home[2], "w": c["size"][0], "h": c["size"][1]})
    return {"pointer": [pointer["x"], pointer["y"]] if pointer else None, "screens": screens}


def sway_layout(tree):
    screens = {}

    def leaves(node, out):
        kids = node.get("nodes", []) + node.get("floating_nodes", [])
        if not kids and node.get("pid") and node.get("visible") and not node.get("fullscreen_mode"):
            r = node["rect"]
            out.append((node["id"], r))
        for k in kids:
            leaves(k, out)

    for o in tree.get("nodes", []):
        if o.get("type") != "output" or o["name"] == "__i3":
            continue
        r = o["rect"]
        found = []
        leaves(o, found)
        space = next((w["rect"] for w in o.get("nodes", []) if w["name"] == o.get("current_workspace")), r)
        bottom = max(0, r["y"] + r["height"] - space["y"] - space["height"])
        screens[o["name"]] = {"x": r["x"], "y": r["y"], "w": r["width"], "h": r["height"], "bottom": bottom, "windows": [{"id": str(i), "x": w["x"] - r["x"], "y": w["y"] - r["y"], "w": w["width"], "h": w["height"]} for i, w in found]}
    return {"pointer": None, "screens": screens}


def hypr_ask(path, what):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
        s.settimeout(2)
        s.connect(path)
        s.sendall(b"j/" + what)
        out = b""
        while True:
            part = s.recv(65536)
            if not part:
                return json.loads(out)
            out += part


def sway_ask(path):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
        s.settimeout(2)
        s.connect(path)
        s.sendall(b"i3-ipc" + struct.pack("=II", 0, 4))
        need = 14
        out = b""
        while len(out) < need:
            part = s.recv(65536)
            if not part:
                raise OSError("sway closed the connection")
            out += part
            if need == 14 and len(out) >= 14:
                need = 14 + struct.unpack("=I", out[6:10])[0]
        return json.loads(out[14:need])


def hypr_path():
    sig = os.environ.get("HYPRLAND_INSTANCE_SIGNATURE")
    if not sig:
        return None
    path = os.path.join(os.environ.get("XDG_RUNTIME_DIR", ""), "hypr", sig, ".socket.sock")
    return path if os.path.exists(path) else None


def main():
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    hypr = hypr_path()
    sway = os.environ.get("SWAYSOCK")
    if hypr is None and not sway:
        return 0
    last = None
    turn = 0
    monitors = []
    clients = []
    misses = 0
    while misses < 20:
        try:
            if hypr is not None:
                if turn % 10 == 0:
                    monitors = hypr_ask(hypr, b"monitors")
                if turn % 2 == 0:
                    clients = hypr_ask(hypr, b"clients")
                now = hypr_layout(monitors, clients, hypr_ask(hypr, b"cursorpos"))
            else:
                now = sway_layout(sway_ask(sway))
            misses = 0
        except (OSError, ValueError, KeyError, TypeError):
            misses += 1
            time.sleep(1)
            continue
        turn += 1
        line = json.dumps(now, separators=(",", ":"))
        if line != last:
            last = line
            print(line, flush=True)
        time.sleep(0.1 if hypr is not None else 0.2)
    return 1


if __name__ == "__main__":
    sys.exit(main())
