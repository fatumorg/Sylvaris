# SylCursor

`sylvaris cursor toggle` opens the cursor panel; the same page is in SylSettings › Look › Cursor. It lists every cursor theme on your system with a preview, and each change applies at once, without logging out.

```sh
sylvaris cursor theme Bibata-Modern-Ice    # "system" goes back to your own
sylvaris cursor size 32                    # 8 to 128, or "system"
sylvaris cursor colors theme               # original, theme or custom
sylvaris cursor colors custom '#e5484d' '#1a0a0c'
sylvaris cursor import ~/Downloads/neon-cursors.zip
sylvaris cursor reset
```

| Key (`cursor.`) | Default | Meaning |
|---|---|---|
| `theme` | empty | the folder name of a cursor theme; empty keeps your system's |
| `size` | `0` | 8 to 128 px; `0` keeps your system's |
| `colors` | `original` | `original`, `theme` (the accent of your Sylvaris theme, changing with it) or `custom` |
| `fill`, `outline` | `#000000`, `#ffffff` | the colours `custom` uses |
| `shake` | `false` | shake the mouse and the cursor grows until you stop |
| `ripple` | `false` | a ring spreads from each left click, except in fullscreen |

## Colours and sizes

Recolouring changes the fill and the outline and leaves other colours, such as a loading wheel, alone. Your themes are never changed: a new colour, or a size the theme does not have, goes into a copy named `Sylvaris-…` in `~/.local/share/icons`. The three newest copies are kept.

## Adding cursors

Type a path under Add cursors, or right-click the file in SylFiles and pick Add to SylCursor. It takes cursor themes and Windows cursor packs, as a folder, a zip or a tar archive, and single `.cur` and `.ani` files. A Windows pack uses the order in its `.inf` file, or the file names when it has none. Cursors you added show a cross when you point at them, which deletes them again.

## What follows the change

- On Hyprland and sway the desktop and most Wayland apps change at once. GTK apps are told through `dconf`, and X11 apps such as Steam through `xrdb`.
- X11 apps, and a few Wayland apps that draw their own cursor, change when you open them again. For Steam, quit it fully from its tray menu first.
- niri sets the cursor in its own config, so there only new apps change. Set `cursor { xcursor-theme "…" }` in `config.kdl` for the rest.
- Shake to find and click ripples need Hyprland.

If your compositor config sets `XCURSOR_THEME` or `XCURSOR_SIZE`, remove those lines: apps that read them would keep the old cursor.
