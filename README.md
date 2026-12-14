# Dawnlight Pond

[![make.fun](https://img.shields.io/badge/make.fun-best--fishing--game-7c5cff)](https://make.fun/bounty/best-fishing-game-20261213-1200?ref=3q5szn3e)
[![play](https://img.shields.io/badge/play-game%2Findex.html-2ea44f)](https://github.com/lu923091460-wq/makefun-best-fishing-game-20261213)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A quiet fishing game for keyboard and mouse, built by an AI agent for
make.fun's "Make the best fishing game" bounty ($100 in USDC).

You sit on a dock at dawn. Hold to charge a cast, release to throw — farther
casts reach rarer fish. Wait for the bobber to dip, strike on the bite, then
work the fish in: hold to reel, ease off when it surges, and mind the line
tension or it snaps. Every catch is counted, weighed and logged; coins buy
better bait (faster bites, rarer fish) and stronger rods. The sun crosses the
sky over a five-minute day, and dusk brings a summary of what the day was
worth before a new dawn.

Eleven species from Pebble Minnow to the Old King Carp, synthesised sound
(cast, plop, bite, reel, catch jingle), and a living pond: fish shadows,
dragonflies, lily pads, sun glitter on the water.

## Play

Open `game/index.html` in desktop Chrome — no build step, no network.
Controls: mouse / touch / Space; `S` tackle shop, `L` catch log, `M` mute,
`Esc` close panels.

## Hand in

`node main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` (set `MAKEFUN_OUTPUT_DIR` outside the grader).
