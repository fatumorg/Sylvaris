export const LEGENDS = [
    { name: "the Long Dark", text: "Before the first light there was the Margin: one thin strip of ground with nothing above it. Seven folk walked it in the dark, holding on to each other's sleeves, and counted steps so nobody would notice how far it was. At step forty thousand and eleven the sky switched on. They have called the ground under it home ever since." },
    { name: "the First Lamp", text: "Glim grew wild in the dark, and nobody dared to touch it, because it hummed. Wick's grandmother picked one up to ask what it wanted. It wanted to be put on top of something. She stacked four stones, set it there, and that was the first lamp. Every settlement still puts one up, and nobody walks past one without slowing down." },
    { name: "the Bridge of Two Grounds", text: "Where one sky ends another begins, and there is a gap between them. Odo and Bramble spent a whole season building a bridge over it. It stood for one afternoon. Odo says the slate was bad. Bramble says nothing. Pim was sitting on it at the time, and brings it up more often than anyone would like." },
    { name: "the Hand", text: "Now and then something reaches down, lifts a person into the air and sets them somewhere else. Odo files it under weather. Sorrel leaves it presents. Moth noticed that it is gentler when it is not in a hurry, and concluded that it must be somebody." },
    { name: "the Night the Windows Fell", text: "The great panes hang in the sky and nobody built them. Once they all vanished in the same moment, with eleven folk sitting on top. Nobody was hurt, but it rained hats for a while. Since then you knock before you climb one, and you never fall asleep on one without telling a friend." },
    { name: "the Seventh", text: "Seven crossed the Margin and six settled. The seventh, Tam, said the ground could not simply stop, and walked on to see. The footprints go to the edge of the last screen and do not turn round. There is always one hut with a door facing that way." }
]

export const LORE = {
    bramble: { past: "Counted the steps out loud all through the Long Dark so that the others had something to follow, and has not really stopped looking after everyone since. Drew the plans for the first settlement with a stick.", wish: "To finish one building and have it still be there a year later.", secret: "Still counts steps when worried.", ties: { odo: 0.45, sorrel: 0.3 } },
    pim: { past: "Found asleep in a clay pit as a sprig, with no idea how long. Learned to climb before learning to walk, and to fall before either. Was sitting on the Bridge of Two Grounds when it went.", wish: "To be thrown really, really far.", secret: "Pulled one stone out of the bridge to see what would happen. Has never told Odo.", ties: { sorrel: 0.35, odo: -0.1 } },
    odo: { past: "Cut stone for the lamp road before there was anywhere for it to lead. Wears the bell from the old work yard, which rang when a wall was finished. It has not rung since the bridge.", wish: "To build that bridge again, properly.", secret: "Mends other people's huts at night and blames the wind.", ties: { bramble: 0.45, pim: -0.15 } },
    wick: { past: "Grandchild of the one who lit the First Lamp, and carries a piece of that glim to this day. Knows all the old tales, and tells each one slightly differently.", wish: "To find out what glim is humming about.", secret: "The light went out once. Wick relit it from a friend's lamp and never mentioned it.", ties: { moth: 0.35 } },
    sorrel: { past: "Kept the peace in the Long Dark, when six frightened people had one blanket. Remembers every birthday, every quarrel and who really started it.", wish: "For everybody to sit round one table at the same time.", secret: "Keeps a list of who is owed an apology. Is on it twice.", ties: { bramble: 0.3, pim: 0.35, moth: 0.15 } },
    moth: { past: "Tam's younger sibling. Walked back alone from the edge of the last screen, three days after the others had given up waiting, and will only say that it was quiet there. Awake at night ever since.", wish: "To see one more footprint.", secret: "Answers the glim when it hums.", ties: { wick: 0.35 } }
}

const DEEDS = [["built", "helped finish", "building"], ["finds", "found", "trinket"], ["races", "won", "race"], ["tales", "told", "old tale"], ["flights", "was thrown to another screen", "time"], ["falls", "took", "tumble"]]
export const DEED_KEYS = DEEDS.map(d => d[0])

export function deedsLine(deeds) {
    return DEEDS.filter(d => deeds[d[0]] > 0).map(d => d[1] + " " + deeds[d[0]] + " " + d[2] + (deeds[d[0]] === 1 ? "" : "s")).join(" · ")
}

export function bio(who) {
    if (who.lore)
        return who.lore
    const l = LORE[who.id]
    return l === undefined ? "" : l.past + "\nWish: " + l.wish + "\nSecret: " + l.secret
}
