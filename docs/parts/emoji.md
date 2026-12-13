# SylEmoji

An emoji picker. `sylvaris emoji toggle` opens it with a search field. Type to search by name, or pick a category at the bottom. The arrows move, Tab moves to the next category, and Enter or a click types the emoji into the window you were writing in, then closes the picker. Escape closes it without typing.

Emoji you pick show up first under the clock tab. They look the way your system emoji font draws them, so set the emoji family in fontconfig to change their style across the shell and every other app.

| Key | Default | Meaning |
|---|---|---|
| `emoji.recent` | `24` | recent emoji to keep, 0 to 64, in `~/.local/state/sylvaris/emoji.json`; 0 turns the row off |

```sh
sylvaris emoji toggle
sylvaris emoji type 🎉     # type an emoji into the focused window
sylvaris emoji state
```

`placement.emoji` sets where it opens. Typing goes through the compositor's virtual keyboard, with `wtype` as the fallback.
