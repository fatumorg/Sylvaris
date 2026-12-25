import importlib.util
import pathlib
import unittest

path = pathlib.Path(__file__).resolve().parent.parent / "shell" / "helpers" / "windows.py"
spec = importlib.util.spec_from_file_location("windows", path)
windows = importlib.util.module_from_spec(spec)
spec.loader.exec_module(windows)


class Layout(unittest.TestCase):
    def test_hyprland(self):
        mon = {"id": 1, "name": "DP-5", "x": 100, "y": 690, "width": 3840, "height": 2160, "scale": 2, "reserved": [0, 0, 56, 40], "activeWorkspace": {"id": 6}, "specialWorkspace": {"id": 0}, "transform": 0}
        base = {"mapped": True, "hidden": False, "fullscreen": 0, "monitor": 1, "size": [300, 200]}
        clients = [
            dict(base, address="a", at=[112, 702], workspace={"id": 6}),
            dict(base, address="b", at=[112, 702], workspace={"id": 7}),
            dict(base, address="c", at=[112, 702], workspace={"id": 7}, pinned=True),
            dict(base, address="d", at=[112, 702], workspace={"id": 6}, fullscreen=2),
        ]
        out = windows.hypr_layout([mon], clients, {"x": 5, "y": 6})
        screen = out["screens"]["DP-5"]
        self.assertEqual((screen["w"], screen["h"], screen["bottom"]), (1920, 1080, 40))
        self.assertEqual([w["id"] for w in screen["windows"]], ["a", "c"])
        self.assertEqual((screen["windows"][0]["x"], screen["windows"][0]["y"]), (12, 12))
        self.assertEqual(out["pointer"], [5, 6])

    def test_sway(self):
        rect = lambda x, y, w, h: {"x": x, "y": y, "width": w, "height": h}
        leaf = {"id": 9, "pid": 4, "visible": True, "rect": rect(1930, 20, 400, 300)}
        hidden = dict(leaf, id=10, visible=False)
        space = {"name": "1", "type": "workspace", "rect": rect(1920, 0, 1000, 760), "nodes": [leaf], "floating_nodes": [hidden]}
        out = windows.sway_layout({"nodes": [{"name": "H-1", "type": "output", "current_workspace": "1", "rect": rect(1920, 0, 1000, 800), "nodes": [space]}]})
        self.assertEqual(out["screens"]["H-1"]["bottom"], 40)
        self.assertEqual(out["screens"]["H-1"]["windows"], [{"id": "9", "x": 10, "y": 20, "w": 400, "h": 300}])


if __name__ == "__main__":
    unittest.main()
