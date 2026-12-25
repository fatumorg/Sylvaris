# Desktop Companions

Small folk who live along the bottom of your screen. Bramble, Pim, Odo, Wick, Sorrel and Moth gather reed, clay, slate and glim, build huts, towers, bridges, stairs and lamp posts together, and do the rest of their living in between: chatting, arguing, racing, napping, finding trinkets and giving them away. They hold the ladder for each other, pass materials along and call everyone over for a great hall. They also chase each other across the rooftops, steal blocks, get even, topple a tower now and then, and make up. Nobody scripts it. Each has a character, needs, a short memory and opinions of the others, and decides what to do next from those.

They know you are there, too. They look at your pointer, come over to say hello, swing from it, bring you the trinkets they find and are glad when you come back. They sit on your windows, knock on them and peek inside.

They do not talk. What they think shows in how they move: weight, wind-ups, stumbles, a sulk with hugged knees, a flip off a roof when they feel like it. Their feet stay where they step, and when you pick one up or throw them the whole body goes limp and swings.

Everything happens in a make-believe world. They never read or change your files, and they never move or close a window.

```sh
sylvaris plugins enable companions
sylvaris companions story        # what happened lately
sylvaris companions state
sylvaris companions history      # the milestones of this settlement
sylvaris companions lore odo     # where someone comes from; no name for everything
sylvaris companions toggle       # hide or show them all; also: hide, show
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
| Drag and let go while moving | fly, tumble and get up again; they can land on the top edge of a window |
| Throw or carry one over the edge towards another screen | end up on that screen, also when the screens are not level |
| Right-click, or shake the pointer across one | tumble, get up and fight back, then make up |

However rough the play fight, they always end up liking you. Everywhere else, clicks go through to whatever is behind.

- `layer`: `above` keeps them in front of your windows, `desktop` behind. What they build always stays behind your windows.
- `windows` lets them climb and sit on windows.
- `screens` and `workspaces` limit where they show. With several screens each has its own settlement, and folk wander between them.
- `count`, `cell` (size in pixels), `mouse` and `mischief` do what they say.
- `fps` and `rate` set how often they are drawn and how often the world moves. The world keeps going, undrawn, behind a full-screen window.
- `away` plays out up to two missed hours when Sylvaris starts.

The world is kept in `~/.local/state/sylvaris/companions.json`.

## Hiding them quickly

SylSettings › Shortcuts › Key bindings has "Hide or show companions". One press removes folk and buildings from every screen, the next brings them back. They stay hidden after a restart, and life goes on unseen. In Home Manager: `programs.sylvaris.keybinds."companions toggle" = "SUPER+H";`.

## Where they come from

Each of the six has a past, a wish and a secret, and some of them knew each other before they arrived, which decides who starts out as friends. There are six old tales about the Margin, the First Lamp and the Hand, and they tell them to each other, mostly at night. On top of that every settlement writes its own history: who founded it, the first hut, friendships, feuds, fallen towers and first flights. All of it is on the settings page.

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

Each pose is one row of equal frames in a PNG or WebP, facing right. `stand` is required and fills in for any pose you leave out: `walk`, `run`, `sneak`, `climb`, `sleep`, `sit`, `sulk`, `gather`, `lay`, `cheer`, `dance`, `talk`, `wave`, `eat`, `search`, `look`, `held` and `fall`. `crouch`, `leap`, `land`, `skid`, `rise`, `down`, `punch`, `laugh`, `knock`, `peek`, `petted`, `offer`, `point`, `steady`, `hang`, `trip` and `out` work too. `lore` is a text of up to 600 characters for the settings page. Without a `sheet`, pick a built-in shape with `head` (`sprout`, `bell`, `acorn`, `lantern`, `tufts` or `moth`) and colours with `body` and `trim`.
