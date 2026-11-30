# Pokémon Pokopia (`pokopia`)

## Sources

English Nintendo Switch 2 release, scoped through November 29, 2026. Main Pokédex, Event, and Expansion Pass Part 1 Bubbly Basin. The game registers Pokémon through habitat visits and story encounters. Some registered Pokémon also move in. The pack data covers the three numbered Pokédex lists.

### Frozen build inputs

- `data/pokopia/wiki-pokemon.json` and `wiki-habitats.json` retain the
  Pokédex identity and habitat links, and the habitat labels, picture
  filenames and recipe strings, from the November 28, 2026
  [Pokopia Wiki Pokémon](https://github.com/justatom/pokopia-wiki/blob/main/data/pokemon.json)
  and [habitat](https://github.com/justatom/pokopia-wiki/blob/main/data/habitats.json)
  snapshots (upstream blobs `6542824c` and `dff565a8`, respectively).
  Pokopia Wiki is MIT licensed. The notice is in
  [LICENSE-wiki](../data/pokopia/LICENSE-wiki).
- `data/pokopia/api-events.json` retains Event #008–014 numbers, names and
  sprite URLs from the November 28, 2026 [PokopiAPI](https://github.com/QuesoCaliente/pokopiapi)
  snapshot. PokopiAPI is BSD-3-Clause licensed. The notice is in
  [LICENSE-api](../data/pokopia/LICENSE-api).
- `data/pokopia/serebii-pokemon.json` retains sprite references and the
  rarity, time and weather cells for each included species–habitat pair,
  gathered November 29, 2026 from the species links in Serebii's
  [main](https://www.serebii.net/pokemonpokopia/availablepokemon.shtml),
  [Basin](https://www.serebii.net/pokemonpokopia/basinpokedex.shtml) and
  [Event](https://www.serebii.net/pokemonpokopia/eventpokedex.shtml) indices.
  Blank rarity cells are unknown. A repeated “Common” cell is stored once.
- The supplied November 28 location and live API files and the November 29
  item snapshot were research inputs. The offline build uses the curated
  area names and the recipe aliases recorded below.
- To regenerate the TypeScript, run `python3 scripts/build_pokopia.py`.
  `pnpm check` verifies the generated file against the frozen inputs.

### Art

- `public/sprites/pokopia/` holds 374 Pokémon pictures from the PokopiAPI
  image CDN (`cdn.pokopiapi.com/images/pokemon/`), shrunk to 96px WebP
  (1,010,000 bytes in all). `data/pokopia/sprites.json` maps each entry to
  its file.
- The CDN has no Sableye picture, and it serves Bulbasaur for Mime Jr. and
  Mr. Mime and Voltorb for Gholdengo. Those four come from the
  [PokeAPI/sprites](https://github.com/PokeAPI/sprites) HOME renders for
  #302, #439, #122 and #1000.
- `public/covers/pokopia.jpg` is the square Nintendo eShop artwork from the
  [Nintendo Store listing](https://www.nintendo.com/us/store/products/pokemon-pokopia-switch-2/),
  saved at 512px:
  https://assets.nintendo.com/image/upload/q_auto/f_auto/store/software/switch2/70010000107421/3e3442e12f905ca139f79e4a8f2f4fd6549943948a33db05d22074b91c6a6c28
- `public/pokopia/habitats/` holds 211 pictures from the
  [PokopiAPI CDN](https://cdn.pokopiapi.com/images/habitats/), shrunk to
  300px WebP (1,307,528 bytes in all). [`habitat-art.json`](../data/pokopia/habitat-art.json)
  records the source filename for each picture and the IDs still missing art.
- The [Pokémon endpoint](https://pokopiapi.com/api/v1/pokemon?lang=en)
  lists habitats by name under each Pokémon. The refresh uses the Pokémon's
  dex and slot number to check each pairing against the numbered habitat in
  this pack. [`habitat-art-aliases.json`](../data/pokopia/habitat-art-aliases.json)
  records the 195 API names that differ from the pack names. Each was checked
  against the earlier PokopiAPI downloads and the Pokémon pairings.

#### Art gaps

Refresh habitat art and regenerate the pack with
`uv run scripts/fetch_pokopia_art.py --habitats-only && python3 scripts/build_pokopia.py`.
The manifest's missing list reflects the latest fetch. The list below records
this refresh. PokopiAPI lists an image URL for Event #004 that returns 404.

**Main**

- #157 Spotless Washing station

**Bubbly Basin**

- #001 Basin tall grass
- #002 Basin tall grass and coral
- #003 Swaying flower bed
- #004 Swaying flower bed and coral
- #005 Swaying flower bed and seaweed
- #006 Seaweed and netting
- #007 Coral congregation
- #008 Sandy basin tall grass
- #009 Sandy digging spot
- #010 Sandy speech
- #011 Biteable punching bag
- #012 Marine mossy rest spot
- #013 Molten mossy rest spot
- #014 Creepy chimney rocks
- #015 Chimney rocks dig site
- #016 Discarded treasure
- #017 Playing sailor
- #018 Treasure chest and sparkling jewels
- #019 Ocean rest spot
- #020 Marine shop
- #021 Ocean treasures
- #022 Smoothie-making spot
- #023 Fluffy relaxation
- #024 Canoe dock
- #025 Muddy playtime
- #026 Muddy spa
- #027 Topsy-turvy
- #028 Bubbly bathtub
- #029 Bubbly stage
- #030 Glowing stage for three
- #031 Elegant concert
- #032 Marine teatime
- #033 Nostalgia zone
- #034 Marine makeup stand
- #035 Gorgeous Sleeping Area
- #036 Mermaid's Gym

**Events**

- #004 Treasure-hunting set
- #005 Surrounded by stars
- #006 Exciting beach
- #007 Marine leisure activities
- #008 Give me something good to eat
- #009 Creepy pumpkins
- #010 Abundant apples
- #011 Sweet apple pie
- #012 Apple kitchen

### Metadata and numbering

- https://www.pokemon.com/us/news/pokemon-pokopia-is-available-now-on-nintendo-switch-2
  gives the March 5, 2026 launch, the platform, and Ditto as the player character.
- https://bulbapedia.bulbagarden.net/wiki/Pokopia_Pokédex
  supplies main order #001–300 and shared numbers for alternate forms. Count distinct local numbers for dex completion. Keep form IDs distinct for optional form tracking. Main numbers #041, #059, #060, #079, #108 and #197 each have two rows. #145 has three. There are 308 form rows for 300 numbers.
- https://www.serebii.net/pokemonpokopia/eventpokedex.shtml
  supplies Event order #001 Hoppip through #014 Hydrapple.
- https://bulbapedia.bulbagarden.net/wiki/List_of_Pok%C3%A9mon_by_Pok%C3%A9dex_%28Basin%29_number_in_Pok%C3%A9mon_Pokopia
  supplies Basin order #001–050. #028 Frillish and #029 Jellicent each list male and female forms, giving 52 form rows for 50 numbers.
- https://bulbapedia.bulbagarden.net/wiki/Cloud_Island_Pokédex
  identifies the separate Cloud Island Pokédex and its shared numbering.
- https://github.com/justatom/pokopia-wiki/tree/main/data
  is the source of the supplied English Pokémon, habitats, locations and items snapshots. Their dex totals are 308 main rows, 7 event rows and 52 Basin rows.
- https://github.com/QuesoCaliente/pokopiapi
  is the source of the supplied Spanish Pokémon snapshot. It includes 14 Event rows. Use the English Event Dex for names. Keep the Basin gender forms documented above.

### Habitat and species location rows

Use each Pokémon–habitat combination's `Location` cell. For instance, Bulbapedia #001 Tall grass gives Geodude “Common, Palette Town only” while other Pokémon use the recipe elsewhere. #020 Picnic set has a different town per Pokémon. Serebii's individual species rows also include the Cloud Island locations.

- https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pokémon_Pokopia/Habitats_01-10
- https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pokémon_Pokopia/Habitats_11-20
- https://www.serebii.net/pokemonpokopia/locations/palettetown.shtml

| Area | Ordinary habitat recruits with one local town | Source |
| --- | --- | --- |
| Withered Wasteland | Pichu, Gulpin | [Pichu](https://www.serebii.net/pokemonpokopia/pokedex/pichu.shtml), [Gulpin](https://www.serebii.net/pokemonpokopia/pokedex/gulpin.shtml) |
| Bleak Beach | Paldean Wooper | [Marshy tall grass](https://www.serebii.net/pokemonpokopia/pokedex/paldeanwooper.shtml) |
| Rocky Ridges | Toxel | [Lazy-photo album scrolling](https://www.serebii.net/pokemonpokopia/pokedex/toxel.shtml) |
| Sparkling Skylands | Alakazam, Gyarados, Dedenne | [Alakazam](https://www.serebii.net/pokemonpokopia/pokedex/alakazam.shtml), [Illuminated waterfall](https://www.serebii.net/pokemonpokopia/pokedex/gyarados.shtml), [Tire Park](https://www.serebii.net/pokemonpokopia/pokedex/dedenne.shtml) |
| Palette Town | Koffing, Weezing, Tangela, Scizor, Cramorant, standard Pikachu, Munchlax, standard Snorlax, Vikavolt, Machop, Geodude, Magby, Mawile, Rowlet, Skwovet, Tinkatink, Vaporeon, Jolteon, Flareon, Espeon, Umbreon, Leafeon, Glaceon and Sylveon | [Individual pages from Serebii's roster](https://www.serebii.net/pokemonpokopia/locations/palettetown.shtml), [24-row table](https://playtested.guide/pokemon-pokopia/guides/area-completion-guides/#palette-town) |
| Cloud Island | Standard Tangrowth, Bench with greenery | [Tangrowth](https://www.serebii.net/pokemonpokopia/pokedex/tangrowth.shtml) |
| Bubbly Basin | Floatzel, Marine shop | [Floatzel](https://www.serebii.net/pokemonpokopia/pokedex/floatzel.shtml) |

The requested roster yields 37 pairings when each species page's qualifying
habitats is counted. Alakazam, Weezing, Munchlax, Snorlax and Tinkatink each
have two. The first five local areas use the ordinary habitat rule for
this Pokédex. Cloud Island cells describe availability in a separate
Pokédex.

| Pokémon | Habitat | Area | Species Location cell |
| --- | --- | --- | --- |
| Pichu | Picnic Set | Withered Wasteland | [Withered Wastelands](https://www.serebii.net/pokemonpokopia/pokedex/pichu.shtml) |
| Gulpin | Tantalizing dining set | Withered Wasteland | [Withered Wastelands](https://www.serebii.net/pokemonpokopia/pokedex/gulpin.shtml) |
| Wooper | Marshy tall grass | Bleak Beach | [Bleak Beach](https://www.serebii.net/pokemonpokopia/pokedex/paldeanwooper.shtml) |
| Toxel | Lazy-photo album scrolling | Rocky Ridges | [Rocky Ridges](https://www.serebii.net/pokemonpokopia/pokedex/toxel.shtml) |
| Alakazam | Surging psychic power | Sparkling Skylands | [Sparkling Skylands](https://www.serebii.net/pokemonpokopia/pokedex/alakazam.shtml) |
| Alakazam | Experiment Space | Sparkling Skylands | [Sparkling Skylands](https://www.serebii.net/pokemonpokopia/pokedex/alakazam.shtml) |
| Gyarados | Illuminated waterfall | Sparkling Skylands | [Sparkling Skylands](https://www.serebii.net/pokemonpokopia/pokedex/gyarados.shtml) |
| Dedenne | Tire Park | Sparkling Skylands | [Sparkling Skylands](https://www.serebii.net/pokemonpokopia/pokedex/dedenne.shtml) |
| Koffing | Trash collection site | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/koffing.shtml) |
| Weezing | Good old-fashioned antiques | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/weezing.shtml) |
| Weezing | Trash collection site | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/weezing.shtml) |
| Tangela | Nothin' but Poke Balls | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/tangela.shtml) |
| Scizor | Tree-shaded tall grass | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/scizor.shtml) |
| Cramorant | Hydrated tall grass | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/cramorant.shtml) |
| Pikachu | Picnic Set | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/pikachu.shtml) |
| Munchlax | Bed with a plush | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/munchlax.shtml) |
| Munchlax | Tree-shaded snoozing Snorlax | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/munchlax.shtml) |
| Snorlax | Tree-shaded snoozing Snorlax | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/snorlax.shtml) |
| Snorlax | Good old-fashioned antiques | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/snorlax.shtml) |
| Vikavolt | Tree-shaded flower bed | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/vikavolt.shtml) |
| Machop | Boulder-shaded Tall Grass | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/machop.shtml) |
| Geodude | Tall Grass | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/geodude.shtml) |
| Magby | Pretty flower bed | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/magby.shtml) |
| Mawile | Working the register | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/mawile.shtml) |
| Rowlet | Fresh Veggie Field | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/rowlet.shtml) |
| Skwovet | Tree-shaded tall grass | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/skwovet.shtml) |
| Tinkatink | Large luggage carrier | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/tinkatink.shtml) |
| Tinkatink | Oversized dumping ground | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/tinkatink.shtml) |
| Vaporeon | Boundless blue beverage | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/vaporeon.shtml) |
| Jolteon | Electrifying potatoes | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/jolteon.shtml) |
| Flareon | Burning-hot spice | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/flareon.shtml) |
| Espeon | Elegant daytime treats | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/espeon.shtml) |
| Umbreon | Dark-chocolate cookies | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/umbreon.shtml) |
| Leafeon | Leafy greens sandwich | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/leafeon.shtml) |
| Glaceon | Chilly shaved ice | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/glaceon.shtml) |
| Sylveon | Lovely ribbon cake | Palette Town | [Palette Town](https://www.serebii.net/pokemonpokopia/pokedex/sylveon.shtml) |
| Tangrowth | Bench with greenery | Cloud Island | [Cloud Island](https://www.serebii.net/pokemonpokopia/pokedex/tangrowth.shtml) |

Listed local routes additionally have Cloud Island location cells in Serebii. Standard Tangrowth requires Cloud Island and uses its separate dex. See Open questions for Floatzel and Tinkatuff.

- https://www.serebii.net/pokemonpokopia/pokedex/pikachu.shtml
  lists standard Pikachu as `Picnic Set` in Palette Town and Cloud Island. Peakychu shares #079 and appears in the Bleak Beach story.
- https://www.serebii.net/pokemonpokopia/pokedex/gastrodon.shtml
  and https://pokopiaguide.com/pokedex/favorites/ocean-vibes
  give Ocean fishing spot for East Sea and West Sea Gastrodon.
- https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pokémon_Pokopia/Habitats_71-80
  gives Beach set for Curly, Droopy and Stretchy Tatsugiri, each Rare.
- https://www.serebii.net/pokemonpokopia/pokedex/ditto.shtml
  gives #047 for Ditto. Ditto is the player character from the opening.
- https://www.serebii.net/pokemonpokopia/habitats.shtml
  supplies the weather and light mechanics. The English species rows use Morning, Day, Evening, Night and Sun, Cloud, Rain. These are usable guide labels pending the retail UI wording check.

### Story and special encounters

- https://www.serebii.net/pokemonpokopia/importantrequests.shtml
  supplies Kyogre, Raikou, Volcanion, Mewtwo and Manaphy story checkpoints. The first four register at their corresponding local story encounters. In Bubbly Basin, Manaphy registers at the completed Ocean Temple.
- https://www.serebii.net/pokemonpokopia/legendary.shtml
  supplies the 15-Pokémon builds and materials for Articuno (Freezing Chambers), Zapdos (Abandoned Power Plant) and Moltres (Altar of Flame). The kits are in Palette Town.
- https://pokopiadex.com/guides/legendary-pokemon-pokopia
  supplies the distinction between first registration and residence. Kyogre, Lugia and Ho-Oh are documented as visitors. Raikou and Mewtwo can join a town after a later Dream Island encounter. Volcanion can move in after a second Rocky Ridges party and cannon fireworks.
- https://bulbapedia.bulbagarden.net/wiki/Tide_Bell
  and https://bulbapedia.bulbagarden.net/wiki/Clear_Bell
  source the one-bell encounters. Tidal Bell follows the three birds and uses five Silver Feathers and five Rare Pokémetal. Clear Bell follows the three beasts and uses five Rainbow Feathers and five Rare Pokémetal.
- https://en-americas-support.nintendo.com/app/answers/detail/a_id/71382/~/how-to-visit-a-dream-island-%28pok%C3%A9mon-pokopia%29
  supplies Drifloon's habitat and doll requirements. The legendary guide above links the themed islands to Suicune (Eevee doll), Raikou (Pikachu doll), Entei (Arcanine doll), Mewtwo (Dragonite doll), and Basin #049 Phione (Starmie doll).
- The legendary table gives 27 distinct Mysterious Slates for #300 Mew. Assemble the picture in the Withered Wasteland ruins near the Pokémon Center.
  https://www.serebii.net/pokemonpokopia/legendary.shtml
- https://www.nintendolife.com/guides/pokemon-pokopia-phione-manaphy
  supplies the Bubbly Basin Starmie doll route, the Dream Island search for Phione, and Manaphy in the completed Ocean Temple.

### Sourced Pokémon notes

| Entry | Source excerpt |
| --- | --- |
| Tangrowth (#041) | [Bench with greenery](https://www.serebii.net/pokemonpokopia/pokedex/tangrowth.shtml) |
| Ditto (#047) | [you play as a Ditto](https://www.pokemon.com/us/news/pokemon-pokopia-is-available-now-on-nintendo-switch-2) |
| Gastrodon (#060) | [Ocean fishing spot](https://www.serebii.net/pokemonpokopia/pokedex/gastrodoneastsea.shtml) |
| Tatsugiri (#145) | [Tatsugiri (Droopy)](https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pokémon_Pokopia/Habitats_71-80) |
| Tatsugiri (#145) | [Tatsugiri (Stretchy)](https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pokémon_Pokopia/Habitats_71-80) |
| Kyogre (#289) | [Once the humidity reaches 100](https://www.serebii.net/pokemonpokopia/importantrequests.shtml) |
| Raikou (#290) | [Ocean Dream Island](https://pokopiadex.com/guides/legendary-pokemon-pokopia) |
| Entei (#291) | [Volcanic Dream Island](https://pokopiadex.com/guides/legendary-pokemon-pokopia) |
| Suicune (#292) | [Wasteland Dream Island](https://pokopiadex.com/guides/legendary-pokemon-pokopia) |
| Volcanion (#293) | [Party Curry](https://www.pokodexapp.com/guides/volcanion-return-fireworks-stay) |
| Articuno (#294) | [Freezing Chambers](https://www.serebii.net/pokemonpokopia/legendary.shtml) |
| Zapdos (#295) | [Abandoned Power Plant](https://www.serebii.net/pokemonpokopia/legendary.shtml) |
| Moltres (#296) | [Altar of the Flame](https://www.serebii.net/pokemonpokopia/legendary.shtml) |
| Lugia (#297) | [Ring it in an open space](https://bulbapedia.bulbagarden.net/wiki/Tide_Bell) |
| Ho-Oh (#298) | [Ring it in an open space](https://bulbapedia.bulbagarden.net/wiki/Clear_Bell) |
| Mewtwo (#299) | [Sky Dream Island](https://pokopiadex.com/guides/legendary-pokemon-pokopia) |
| Mew (#300) | [27 different Mysterious Slates](https://www.serebii.net/pokemonpokopia/legendary.shtml) |

### Event habitats

The calendar supplies distribution dates and the individual Pokémon pages give the English habitat cells. Event visitor availability and habitat availability use separate data. Preserve each numbered event entry even after its event window.

https://www.serebii.net/pokemonpokopia/events.shtml

| # | Pokémon | Event and dates (2026, local calendar) | English habitat cells |
| --- | --- | --- | --- |
| 001 | Hoppip | More Spores for Hoppip, Mar 10–Mar 25 | Yellow carpet. [Hoppip](https://www.serebii.net/pokemonpokopia/pokedex/hoppip.shtml) |
| 002 | Skiploom | More Spores for Hoppip, Mar 10–Mar 25 | Yellow carpet; Field-trip friends. [Skiploom](https://www.serebii.net/pokemonpokopia/pokedex/skiploom.shtml) |
| 003 | Jumpluff | More Spores for Hoppip, Mar 10–Mar 25 | Yellow carpet; Dandelion lunchtime. [Jumpluff](https://www.serebii.net/pokemonpokopia/pokedex/jumpluff.shtml) |
| 004 | Sableye | Sableye’s Gem Hunt, Apr 29–May 14 | Treasure-hunting set. [Sableye](https://www.serebii.net/pokemonpokopia/pokedex/sableye.shtml) |
| 005 | Jirachi | Wish Upon a Jirachi, Jun 23–Jul 8 | Surrounded by stars. [Jirachi](https://www.serebii.net/pokemonpokopia/pokedex/jirachi.shtml) |
| 006 | Feebas | Fetching Scales for Feebas, Aug 13–Aug 28 | Exciting beach. [Feebas](https://www.serebii.net/pokemonpokopia/pokedex/feebas.shtml) |
| 007 | Milotic | Fetching Scales for Feebas, Aug 13–Aug 28 | Marine leisure activities. [Milotic](https://www.serebii.net/pokemonpokopia/pokedex/milotic.shtml) |
| 008 | Pumpkaboo | Pumpkaboo’s Sweet Surprises, Oct 17–Nov 1 | Give me something good to eat. [Pumpkaboo](https://www.serebii.net/pokemonpokopia/pokedex/pumpkaboo.shtml) |
| 009 | Gourgeist | Pumpkaboo’s Sweet Surprises, Oct 17–Nov 1 | Creepy pumpkins. [Gourgeist](https://www.serebii.net/pokemonpokopia/pokedex/gourgeist.shtml) |
| 010 | Applin | Apples to Applin, Nov 16–Dec 1 | Abundant apples; Sweet apple pie; Apple kitchen. [Applin](https://www.serebii.net/pokemonpokopia/pokedex/applin.shtml) |
| 011 | Flapple | Apples to Applin, Nov 16–Dec 1 | Apple kitchen. [Flapple](https://www.serebii.net/pokemonpokopia/pokedex/flapple.shtml) |
| 012 | Appletun | Apples to Applin, Nov 16–Dec 1 | Sweet apple pie. [Appletun](https://www.serebii.net/pokemonpokopia/pokedex/appletun.shtml) |
| 013 | Dipplin | Apples to Applin, Nov 16–Dec 1 | Abundant apples. [Dipplin](https://www.serebii.net/pokemonpokopia/pokedex/dipplin.shtml) |
| 014 | Hydrapple | Apples to Applin, Nov 16–Dec 1 | Abundant apples. [Hydrapple](https://www.serebii.net/pokemonpokopia/pokedex/hydrapple.shtml) |

The seven later Pokémon use the API snapshot identities and the English
species rows above. The English Habitat Dex supplies five more recipes
and pictures.

| Habitat | Recipe source |
| --- | --- |
| Give me something good to eat | [Give me something good to eat](https://www.serebii.net/pokemonpokopia/habitatdex/givemesomethinggoodtoeat.shtml) |
| Creepy pumpkins | [Creepy pumpkins](https://www.serebii.net/pokemonpokopia/habitatdex/creepypumpkins.shtml) |
| Abundant apples | [Abundant apples](https://www.serebii.net/pokemonpokopia/habitatdex/abundantapples.shtml) |
| Sweet apple pie | [Sweet apple pie](https://www.serebii.net/pokemonpokopia/habitatdex/sweetapplepie.shtml) |
| Apple kitchen | [Apple kitchen](https://www.serebii.net/pokemonpokopia/habitatdex/applekitchen.shtml) |

### Habitat recipe labels

https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex and
https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex_(Basin) give the English
recipe criteria. Preserve categories, terrain and states such as
`Seat (any)`, `Water`, and `(powered)`. Match concrete items to
https://github.com/justatom/pokopia-wiki/blob/main/data/items.json after
normalizing quantity and case. The aliases below preserve the input quantity and item state. The
vegetable field singular label is provisional.

| Snapshot label | Recipe label and source |
| --- | --- |
| `Bareel` | [Barrel](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex#List_of_Habitats) |
| `Counter)` | [Counter](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Despot Fossil body` | [Despot Fossil (body)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Despot fossil head` | [Despot Fossil (head)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Despot fossil legs` | [Despot Fossil (legs)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Despot fossil tail` | [Despot Fossil (tail)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Excavatin tools` | [Excavation tools](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Fire pit` | [Firepit](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Garbage bins` | [Garbage bin](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Headbutt Fossil body` | [Headbutt Fossil (body)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Headbutt fossil head` | [Headbutt Fossil (head)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Headbutt fossil tail` | [Headbutt Fossil (tail)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Hnaging scroll` | [Hanging scroll](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Hot spring spout` | [Hot-spring spout](https://bulbapedia.bulbagarden.net/wiki/List_of_items_by_category_in_Pok%C3%A9mon_Pokopia) |
| `Iron scaffolding` | [Iron scaffold](https://pokopiaworld.org/habitats/construction-site-generator) |
| `Large Plam Tree` | [Large palm tree](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Lightning (any)` | [Lighting (any)](https://playtested.guide/pokemon-pokopia/guides/habitats/) |
| `Magzine Rack` | [Magazine rack](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Poke Ball bed` | [Poké Ball bed](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Poke Ball light` | [Poké Ball light](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Poke Ball sofa` | [Poké Ball Sofa](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Poke Ball table` | [Poké Ball table](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Sandtoys` | [Sand toys](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Seast (any)` | [Seat (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Set (any)` | [Seat (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Sewer hold cover` | [Sewer-hole cover](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Shield Fossil body` | [Shield Fossil (body)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Shield fossil head` | [Shield Fossil (Head)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Shield fossil tail` | [Shield Fossil (tail)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `slender candles` | [Slender candle](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Smalle Vase` | [Small vase](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Spotlights` | [Spotlight](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Stead (any)` | [Seat (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Tabled (any)` | [Table (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Telvision` | [Television](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Tundra Fossil body` | [Tundra Fossil (body)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Tundra fossil head` | [Tundra Fossil (head)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Tundra fossil tail` | [Tundra Fossil (tail)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Vegetable fields (any)` | [Vegetable field (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Watee bin (any)` | [Waste bin (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |
| `Wing Fossil body` | [Wing fossil (body)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Wing fossil head` | [Wing Fossil (head)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Wing fossil left wing` | [Wing Fossil (left wing)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Wing fossil right wing` | [Wing Fossil (right wing)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Wing fossil tail` | [Wing Fossil (tail)](https://github.com/justatom/pokopia-wiki/blob/main/data/items.json) |
| `Wste bin (any)` | [Waste bin (any)](https://bulbapedia.bulbagarden.net/wiki/Habitat_Dex) |

## Open questions

- Tinkatuff's Large luggage carrier appears in Palette Town and Cloud Island, while its Sewer-hole inspection appears in every base town and Cloud Island in Serebii. That second rarity cell is blank. Confirm a first sewer spawn outside Palette Town before assigning a global species lock.
  https://www.serebii.net/pokemonpokopia/pokedex/tinkatuff.shtml
- Confirm a first Floatzel spawn on Cloud Island. Serebii lists Cloud Island and Bubbly Basin. The Spanish snapshot lists Bubbly Basin alone.
  https://www.serebii.net/pokemonpokopia/pokedex/floatzel.shtml
- Record paired Switch captures of `No. Registered:` before and after registering an extra form. Sources agree on 300/14/50 numbered entries. The exact Ditto #047 registration moment also needs an opening save check.
  https://www.serebii.net/pokemonpokopia/eventpokedex.jpg
- Verify expanded English Habitat Dex time and weather text or icon-only labels. Guides give Morning, Day, Evening and Night and use both noun and adjective weather labels. Clock boundaries need separate confirmation.
  https://www.serebii.net/pokemonpokopia/habitatdex.jpg
- Confirm the Hoppip local end hour if timestamps will be shown. The US launch article says 4:59 p.m. on March 25. The original calendar day is confirmed.
  https://www.pokemon.com/us/news/pokemon-pokopia-is-available-now-on-nintendo-switch-2
- Confirm the minimum seat count for Picnic set, the accepted Canvas variants for Tiny atelier, and any category allowlists needed for substitutions. Bulbapedia's Picnic criteria cell lists one seat and Nintendo Life lists two.
  https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pokémon_Pokopia/Habitats_11-20
  https://www.nintendolife.com/guides/pokemon-pokopia-complete-pokedex-all-pokemon-habitats

- Confirm which recipe requirements accept a placed structure or kit. Furnace,
  Moonlight dance statue, Waterwheel and Windmill retain their snapshot
  labels. Streetlight and Tree Stump substitutions still need variant lists.
  https://pokopiahabitats.com/building/furnace
  https://github.com/justatom/pokopia-wiki/blob/main/data/items.json
