# Desktop Companions

Small folk who live along the bottom of your screen. Bramble, Pim, Odo, Wick, Sorrel and Moth gather reed, clay, slate and glim, build huts, towers, bridges, stairs and lamp posts together, and do the rest of their living in between: chatting, arguing, racing, napping, finding trinkets and giving them away. They hold the ladder for each other, pass materials along and call everyone over for a great hall. They also chase each other across the rooftops, steal blocks, get even, topple a tower now and then, and make up. Nobody scripts it. Each has a character, needs, a short memory and opinions of the others, and decides what to do next from those.

They know you are there, too. They look at your pointer, come over to say hello, swing from it, bring you the trinkets they find and are glad when you come back. They sit on your windows, knock on them and peek inside.

Everything happens in a make-believe world. They never read or change your files, and they never move or close a window.

```sh
sylvaris plugins enable companions
sylvaris companions story        # what happened lately
sylvaris companions state
sylvaris companions poke pim     # also: hit, feed
sylvaris companions skip 30      # play the next 30 minutes at once
sylvaris companions reset        # start a new world
```

With Home Manager: `programs.sylvaris.plugins.enabled.companions = true;`, and the settings below under `programs.sylvaris.companions`.

## Living with them

| Do this | And they |
|---|---|
| Click | say hello; after too many clicks in a row they get cross |
| Move the pointer back and forth over one slowly | enjoy being petted |
| Double-click | get a berry |
| Drag, then let go gently over a window | stay there on a little shelf, and move along with the window |
| Drag and let go while moving | fly; they can land on the top edge of a window |
| Right-click, or shake the pointer across one | tumble, get up and fight back, then make up |

However rough the play fight, they always end up liking you. Everywhere else, clicks go through to whatever is behind.

- `layer`: `above` keeps them in front of your windows, `desktop` behind. What they build always stays behind your windows.
- `windows` lets them climb and sit on windows.
- `screens` and `workspaces` limit where they show. With several screens each has its own settlement, and folk wander between them.
- `count`, `cell` (size in pixels), `mouse` and `mischief` do what they say.
- `fps` and `rate` set how often they are drawn and how often the world moves. The world keeps going, undrawn, behind a full-screen window.
- `away` plays out up to two missed hours when Sylvaris starts.

The world is kept in `~/.local/state/sylvaris/companions.json`.

## Limits

- Window positions come from Hyprland and sway. On niri they stay on the ground.
- Only Hyprland shares where the pointer is, so on sway and niri they do not come over to it, swing from it or notice it being shaken. Everything you do by clicking works everywhere.
- Changing `cell` starts a new settlement, because the ground gets a different width.

## Character packs

A pack is a folder in `~/.config/sylvaris/companions/<name>/` with a `pack.json` and its images. Set `companions.pack` to the folder name to use it.

```json
{
  "name": "My folk",
  "folk": [
    {
      "id": "dot",
      "name": "Dot",
      "likes": "clay",
      "traits": { "diligent": 0.4, "playful": 0.9, "curious": 0.7, "social": 0.8, "mischief": 0.2, "grumpy": 0.1 },
      "sheet": {
        "file": "dot.png",
        "width": 64,
        "height": 92,
        "poses": {
          "stand": { "row": 0, "frames": 2, "fps": 2 },
          "walk": { "row": 1, "frames": 8, "fps": 12 }
        }
      }
    }
  ]
}
```

Each pose is one row of equal frames in a PNG or WebP, facing right. `stand` is required and fills in for any pose you leave out: `walk`, `run`, `sneak`, `climb`, `sleep`, `sit`, `sulk`, `gather`, `lay`, `cheer`, `dance`, `talk`, `wave`, `eat`, `search`, `look`, `held` and `fall`. Without a `sheet`, pick a built-in shape with `head` (`sprout`, `bell`, `acorn`, `lantern`, `tufts` or `moth`) and colours with `body` and `trim`.
