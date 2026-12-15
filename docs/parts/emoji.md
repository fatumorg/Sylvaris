# SylEmoji

An emoji picker. `sylvaris emoji toggle` opens it with a search field. Type to search by name, or pick a category at the bottom. The arrows move, Tab moves to the next category, and Enter or a click types the emoji into the window you were writing in. The picker stays open so you can pick more; Escape, a left or right click outside it, or leaving the text field closes it.

When a text field has focus, the picker opens right under it, the way an input method's candidate list does. Sylvaris is the system input method for this, so when `XMODIFIERS`, `GTK_IM_MODULE` or `QT_IM_MODULE` names fcitx, IBus or another input method, Sylvaris leaves the slot to it and the picker opens at `placement.emoji`; apps that never report their text field (XWayland apps, Electron without its Wayland IME flag) get the picker at `placement.emoji` instead.

Emoji you pick show up first under the clock tab. They look the way your system emoji font draws them, so set the emoji family in fontconfig to change their style across the shell and every other app.

| Key | Default | Meaning |
|---|---|---|
| `emoji.recent` | `24` | recent emoji to keep, 0 to 64, in `~/.local/state/sylvaris/emoji.json`; 0 turns the row off |

```sh
sylvaris emoji toggle
sylvaris emoji type 🎉     # type an emoji into the focused window
sylvaris emoji state
```

`placement.emoji` sets where it opens when no text field is reported: `pointer` (the default) opens it under the mouse pointer on Hyprland and falls back to the top centre elsewhere, or pick a corner or `center`. Under a text field, emoji go in through the input method; elsewhere through the compositor's virtual keyboard, with `wtype` as the fallback.
