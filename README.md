# Dust Signal

An isometric post-apocalyptic wasteland game where every pixel on screen is a text character. A real 3D world (dunes, wrecks, ruins, toxic lakes, a ribcage the size of a house) is rendered and then rebuilt cell by cell out of glyphs, in the browser, at 60 fps.

**Play it: <https://qc20.github.io/Dust-Signal/>**

![Toxic lake under a moonlit night](docs/lake.png)

## The run

The ash came and the Ashfall Basin went quiet. Five radio relays on the dust band are dark. Reboot each one, reach Tower Nine and hold the transmitter until the whole basin hears it. You have nine minutes before the storm wall arrives.

- Ten kinds of creature roam the basin, each with its own way of hunting you (see below). They come at you when you make noise, and they come in waves when a relay wakes up.
- You carry a pipe and a scrap rifle. Three more guns turn up in the field (see below), plus pipe grenades and molotovs, and scrap vests and riot plate you wear.
- The green lakes reflect the moon and the ruins around them. They are also radioactive. Radiation lowers your maximum health. Iodine and clean water bring it back down, and Rad-Shield pills slow it for a minute.
- Rounds, medkits, food (beans, jerky, clean water), anti-radiation supplies and scrap lie around ruins and drop from kills. Walk over them to pick them up.
- A cyan marker, a dotted trail on the ground and the compass always point to the next relay. If you wander for a while without getting closer, the game points the way again.
- As the storm builds, visibility shrinks, the air fills with blown sand, and more enemies arrive.
- The whole simulation runs at 90% of real time (`BALANCE.gameSpeed`), so fights are a little less twitchy. Menus, the radio and the field guide run at full speed.

### Level 2: the Blackpine

Sending the first signal from Tower Nine opens the ridge. The Blackpine is a dark conifer forest with granite outcrops and tannin bogs, a sawmill, the abandoned Checkpoint Kilo, a fire lookout and a row of cabins. Five repeaters feed the Kessel Array, a radio dish on a mountain shoulder. Instead of a storm wall a crown fire walks in from the east: in the last few minutes it throws spot fires ahead of itself, and they land near you. Better-made guns drop here.

After a win in the basin the end screen offers to cross the ridge straight away, carrying your health, armour, guns and throwables with you. Once the Blackpine is open, `1` and `2` on the title screen pick the level.

### Adaptive difficulty

A director keeps the game hard but fair. It tracks two numbers:

- **Rating**, saved between runs. Deaths push it down (more if you die early, and faster when you die several times in a row). Wins push it up (more when you win with time and health to spare).
- **Heat**, for the current run. Losing health quickly cools it. Cruising at full health in a fight warms it slowly.

Together they scale creature damage, health, speed, numbers and wave sizes, and when you are struggling, how often kills drop food and medkits. The HUD shows the current band under the region name (`EASING`, `STEADY`, `PRESSING`, `HUNTING`), and the radio says so when it shifts. A run started right after a death begins cooler.

### Arms

| Weapon | Slot | Notes |
| --- | --- | --- |
| Pipe | 1 | Melee, never runs dry. |
| Scrap rifle | 2 | Slow, hard-hitting, rounds go through one body. Rifle rounds. |
| Rattle carbine | 3 | Fast and loose, spread opens up while you hold the trigger. Carbine rounds. In the Fallen Jet, or off the first raider you kill. |
| Doorknocker | 4 | Pump shotgun. Eight pellets in a cone that shove what they hit. Shells. Behind the counter at Last Stop Fuel and on a porch at the Blackpine cabins. |
| Lancer AR | 5 | Three-round bursts, tight grouping, rounds go through. Military rounds. Checkpoint Kilo in the Blackpine, and sometimes a brute. |
| Pipe grenade | throw | Bounces, rolls, goes off after 1.7 s. Ignores brute armour, sets off gasbags, and hurts you too. |
| Molotov | throw | Bursts on impact. The ground burns for seven seconds and anything that walks through catches fire and spreads it. Fizzles in water. |

Every gun comes in one of five grades: **rusted**, **patched**, **tuned**, **milspec** and **relic**. A better grade hits harder, fires faster and spreads less, and milspec and relic rounds go through one more body. The grade colours the gun's name on the HUD and the glowing strip on the gun in your hands. Walking over a better-made copy of a gun you carry swaps it in. A worse one is stripped for its rounds. Raiders, shades, lampreys and the odd husk drop guns, and every wreck brute drops one, rolled with extra luck.

Most ammo drops turn into rounds for a gun you actually carry, leaning toward the one that is emptiest.

**Armour.** Scrap vests (+35) and riot plate (+60) stack up to 100. Armour soaks 60% of each hit until it wears through. Fire goes straight past it. You can see it on the player: a vest, then shoulders and a helmet above 55.

### Meta progression

Scrap is banked when a run ends: all of it plus a bonus on a win, half of it on a death. Spend it at the **Outfitter** (`O` on the title or end screen):

- **Workbench.** Nine perks with two or three levels each: more health, starting armour, starting rations, deeper pockets for throwables, a bandolier for more rounds, steadier hands, iron lungs, a field medic bonus to healing, and a scavenger bonus to drops and scrap.
- **Kits.** Once you have found the carbine, the Doorknocker or the Lancer in the field, buy a kit to start every run with one. Kits can be left at home.
- **Coats.** Five colourways for the player model, earned with commendations.
- **Commendations.** Twelve one-time awards (send the first signal, make the array sing, win with three minutes to spare, kill three with one grenade, set 25 creatures on fire, carry all five guns, pick up a relic, wake a relay without firing a shot...). Each banks scrap, and some unlock a coat or the Blackpine.
- **Record.** Runs, wins, deaths, kills, best times per level and the last twelve runs.

### The creatures

| Creature | How it hunts |
| --- | --- |
| Rot hound | Fast pack hunter. Bites, then circles while the next bite recharges. |
| Husk | Slow, heavy swings, soaks up rounds. |
| Cinder tick | Tiny swarmer in clutches. Zigzags in and leaps the last few meters. |
| Carrion kite | Flyer. Circles out of reach, then dives through you. |
| Glow spitter | Keeps its distance and lobs radioactive globs that leave burning puddles. |
| Gasbag | Waddles up and bursts. The blast sets off other gasbags. |
| Scav raider | Strafes at range and fires bursts after a visible red sight line. Drops carbines. |
| Dune lamprey | Swims under the sand, erupts beneath you, and can only be hurt while it is up. It cannot cross the road. |
| Dust shade | Nearly invisible stalker that leaves footprints, rushes in and melts away. |
| Wreck brute | Armoured from the front. Roars, then charges in a straight line and stuns itself on walls. |

### Field guide

Press `J` (or the button on the title and pause screens) for the field guide. Every creature, weapon and supply turns on a sand plinth, drawn by the same ASCII renderer as the game, next to its lore and how to beat it. The Basin section flies the camera to each place in the real world. The guide remembers which creatures you have met and how many you have put down.

![Close combat at the campfire](docs/fight.png)

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | Move (screen-relative) |
| `Shift` | Run (uses stamina) |
| `Space` / left click | Fire toward the cursor, or where you face (with aim assist). Swings the pipe when it is selected |
| `Q` | Cycle weapons (the wheel over your head shows what is loaded) |
| `1` – `5` | Pick the pipe, rifle, carbine, Doorknocker or Lancer. On the title screen, pick the level |
| `F` / right click (hold) | Aim a throw (an arc and a landing ring show where it goes), let go to throw |
| `X` | Switch between grenades and molotovs |
| `E` (hold) | Reboot a relay / transmit from Tower Nine or the Kessel Array |
| `O` | Outfitter (title and end screens) |
| `M` | Map |
| `J` | Field guide |
| `[` `]` | Glyph density (fine, normal, coarse, chunky) |
| Mouse wheel | Zoom |
| `N` | Sound on/off |
| `G` | Toggle shape-matched glyphs |
| `Esc` / `P` | Pause (`R` restarts) |

On phones and tablets a virtual stick plus fire, interact, run, weapon-swap and throw (`◉`, hold to aim) buttons appear, with `?` for the field guide.

## How the ASCII look works

Nothing is a sprite. Each frame runs a small pipeline in WebGL2 (three.js):

```text
 mirrored world ──► reflection target ─┐
                                       ├─► cell pass ─► glow (MRT) ─► blur ─┐
 world ──► scene target (MRT) ─────────┘   one fragment per                  ├─► glyph pass ─► screen
          color + material id               character cell                   │
          normal + depth                                         glyph atlas ┘
```

1. **Scene pass.** The world renders at 2 x 3 samples per character cell into two targets at once. The first holds lit color plus a material ID. The second holds view normal plus depth.
2. **Reflection pass.** The whole world is mirrored across the water plane and rendered again. The toxic lakes sample it with ripple distortion. The sky in the reflection is drawn in the shader, so the moon and clouds stay anchored to the camera.
3. **Cell pass.** One fragment per character decides that cell's glyph and color.
   - **Edges.** A depth Laplacian, normal discontinuities and a structure tensor pick `| / - \` along silhouettes and creases.
   - **Shape vectors.** Each glyph's ink is measured in a 2 x 3 grid. Character silhouettes and high-contrast cells pick the glyph whose shape best matches the sub-cell coverage, instead of using a brightness ramp.
   - **Material vocabularies.** Each surface has its own set of characters:
     - Sand is sparse dithered dots with wind ripples and glinting glass shards.
     - The lakebed shows Voronoi cracks drawn as line glyphs.
     - Concrete is a dense letter mosaic with mortar courses.
     - Rust, steel and bone each have their own set.
     - Scrub blades sway with the wind.
     - Fire flickers between `' ^ * " #`.
   - **Water.** Dashed scan rows, reflected glyphs, the moon, and expanding ripple rings drawn as `( ) / \ ~` around wading feet.
   - **Decals and storm.** Footprints and blood are depth-correct because they are tested against the reconstructed world position. The storm adds wind-aligned dust streaks.
4. **Glow and glyph pass.** Only emissive things glow (fire, lamps, eyes, the moon). The final pass stamps glyphs from a runtime-generated atlas and adds glow, a dust haze and a light vignette.

The camera snaps to whole character cells, so static scenery keeps exactly the same glyphs while you move. That removes the crawling look that naive ASCII filters have. HUD text, name tags, particles and prompts are written into the same character grid, so they glow and align with the world.

![Storm wall](docs/storm.png)

## Inspiration

This project combines ideas from several places:

- **Ansenjeo's "ASCII MMORPG" water reflection test**, the TikTok that started this. It inspired the tall grass, the pond reflections, the name tag above the player, and the comment that the moon should follow the camera.
- **Alex Harri, [ASCII characters are not pixels](https://alexharri.com/blog/ascii-rendering).** Glyph selection by shape vectors with contrast enhancement.
- **Acerola's ASCII shader video**, as reimplemented in [p5js-edge-detection-ascii-renderer](https://github.com/humanbydefinition/p5js-edge-detection-ascii-renderer). Directional edge glyphs from Sobel gradients. The edge strength idea comes from Winnemöller's [XDoG paper](https://www.cs.princeton.edu/courses/archive/spring15/cos426/papers/Winnemoeller12.pdf).
- **Brogue.** Shimmering colour jitter on fire and water.
- **Cogmind.** Glyph particles and restraint with background colour.
- **Asciicker.** Proof that a full 3D world built from characters can be played.

## Run it locally

Requires Node 18 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
```

URL flags: `?seed=123` for a different world, `?density=0..3` for glyph size, `?fps` for a frame counter, `?autostart` to skip the title.

## Deploying

Pushes to `main` build the game with [the Pages workflow](.github/workflows/deploy.yml) and publish `dist/`. For that to be what visitors see, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. If it is set to "Deploy from a branch", GitHub publishes the raw repo files instead, and the site shows unstyled HTML because `index.html` points at `/src/main.ts`, which browsers cannot run.

## Project layout

```text
src/engine/          renderer, shaders, glyph atlas, iso camera, overlay grid, input, procedural audio
src/game/content.ts  every creature, weapon, throwable, grade, supply and place: stats, balance and lore
src/game/levels.ts   the two levels: names, radio script, hazard, supplies and colour palette
src/game/director.ts adaptive difficulty
src/game/profile.ts  meta progression saved in localStorage: scrap, perks, kits, coats, commendations
src/game/outfitter.ts the Outfitter screen
src/game/creatures.ts creature models and their animation
src/game/enemies.ts  creature behavior, enemy projectiles, toxic puddles, explosions, fire, spawning
src/game/codex.ts    the field guide
src/game/            world generation, collision, models, game loop and rules, HUD
```

Ammunition, healing, armour, game speed and spawn amounts live in `BALANCE` and the creature tables in `src/game/content.ts`. The director's curves are in `src/game/director.ts`.

Progress is saved in `localStorage` under `dust-signal-profile` (scrap, perks, unlocks) and `dust-signal-director` (difficulty rating). Clear them to start over.

Everything, including sound, is generated at runtime. There are no image or audio assets.

## License

Apache 2.0, see [LICENSE](LICENSE).
