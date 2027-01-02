# LIVING WORLD — Master Game Design Document (V3 Final Blueprint)

> **"A World That Lives Beyond You"**
> Cozy Top-down 2D Pixel Art (Stardew Valley × High-Fantasy Living World Action-Sandbox)

---

## 1. Vision & Core Pillars

1. **100% Open Sandbox Freedom** — No forced main quest, no railroading, no artificial countdown timers. Players may farm, craft, trade, study magic, apprentice under masters, raise a multi-generational family, climb noble ranks, delve dungeons, or simply wander and watch history unfold.
2. **A Truly Living World** — Settlements, economies, dynasties, guild boards, and wilderness ecosystems continue to evolve every day and night via deterministic simulation, whether or not the player intervenes.
3. **Cozy Pixel-Art Tactility Meets Real-Time Action** — Warm Stardew-inspired 2D top-down pixel aesthetics paired with crisp real-time melee and spellcasting combat, readable grimoires, mounts, and cozy domestic life.
4. **Deterministic & Verifiable Architecture** — 100% strict TypeScript separation between headless Simulation (`src/core/`, `src/world/`, `src/sim/`) and Presentation (`src/app/`, `src/render/`), powered by `SeededRNG` and Zod-validated IndexedDB persistence.

---

## 2. Platform & Technical Stack

- **Target Environment:** Web browsers across Desktop, Mobile, and iPad (touch + keyboard/mouse, responsive safe areas, automatic tab-hide / screen-lock pause).
- **Stack:** React + TypeScript (Strict) + Vite + Tailwind CSS + HTML5 Canvas 2D + Zustand + Zod + IndexedDB (`idb`) + Vitest.
- **Persistence:** Morning Autosave + manual save slots in IndexedDB with schema validation via Zod and deterministic RNG state snapshots.

---

## 3. Time, Calendar & Sleep Cycle (Non-Negotiable Invariants)

- **Fixed 1x Pace (NO Speed-Up):** Time flows at a calm, fixed 1x pace (`10 in-game minutes ≈ 7 real seconds`). There are **no** `2x`, `4x`, or fast-forward buttons/hotkeys anywhere in the playable UI.
- **28-Day Seasonal Calendar:**
  - `28 days / season`
  - `4 seasons / year`: `Spring` -> `Summer` -> `Autumn` -> `Winter`
  - `112 days / year`, advancing `year` indefinitely (`Year 1..∞`)
- **Daily Schedule (`06:00 – 02:00`):**
  - Each day starts at `06:00` (`ON_MORNING_WAKE`).
  - Late-night fatigue warnings fire at `00:00` and `01:00` (`ON_LATE_WARNING`).
  - Reaching `02:00` triggers forced exhaustion (`ON_PASS_OUT`), transitioning automatically through the overnight cycle.
- **Sleep-to-Advance-Day & Overnight Pass:**
  - Resting in bed or passing out at `02:00` invokes `requestSleepTransition()`.
  - Runs all registered **Overnight Systems** (`ON_OVERNIGHT_PASS`): crop growth, animal care, NPC life/schedule updates, economy price ticks, dungeon spawns, guild board refreshes, and calamity checks.
  - Triggers **Morning Autosave** and wakes the world at `06:00` of the next day (`ON_MORNING_WAKE`).
- **Safe Tab-Hide Pause:** Whenever `document.hidden` becomes `true` (switching tabs or locking an iPad screen), the clock immediately transitions to `PAUSED` to prevent unattended pass-outs or simulation drift.

---

## 4. World Hierarchy, 3-Ring Chunk Streaming & Travel

### 4.1 6-Tier Spatial Hierarchy
1. **World** (`WorldId`) — Master seed, planetary climate, era, and global history.
2. **Realm / Continent** — Macro biomes, kingdoms, political borders, arcane ley lines.
3. **Region** (`RegionId`) — Distinct ecological & cultural zones (valleys, highlands, marshes, forests, coastlands, peaks).
4. **Territory / Settlement** (`SettlementId`) — **60–100+ procedurally generated & named villages, towns, citadels, hamlets, and capitals**.
5. **Chunk** — Fixed tile grid units (e.g., 16×16 or 32×32 tiles) streamed dynamically around the camera/player.
6. **Tile** — Ground terrain, elevation, foliage, water, tilled soil, roads, structures, and interactive objects.

### 4.2 3-Ring Chunk Streaming Architecture
Never load all world tiles or sprites into the HTML5 Canvas at once:
- **Ring 1 (Active Visual & Real-Time Physics Ring):** Immediate viewport + small margin — full Canvas 2D rendering, real-time collision, combat hitboxes, lighting, and active NPC pathfinding.
- **Ring 2 (Active Simulation Ring):** Surrounding chunks — local AI schedules, creature patrol state, crop/weather visuals pre-warmed.
- **Ring 3 (Buffer / Preload Ring):** Outer halo — asynchronous chunk generation/hydration from deterministic seed + IndexedDB deltas; chunks outside Ring 3 are dehydrated cleanly.

### 4.3 Fast & Scenic Travel
- **Arcane Waystones:** Discoverable ancient monoliths scattered across regions and major settlements allowing fast travel once attuned.
- **Mounts & Horses:** Rideable horses and fantasy mounts with stamina, saddlebags, bonding, stabling, and speed bonuses along road networks.

---

## 5. Population, Society & AI Architecture

- **6 Playable / World Races:** Humans, Elves, Dwarves, Beastkin, Halflings, and Arcane-born (or Fay-touched), each with cultural architecture, lifespans, and traditions.
- **35+ Specialized Professions:** Farmers, Blacksmiths, Alchemists, Enchanters, Herbalists, Bakers, Innkeepers, Carpenters, Tailors, Scholars, Librarians, Guards, Mercenaries, Guildmasters, Cartographers, Fishers, Miners, Ranchers, Stablemasters, Jewelers, Couriers, Priests, Healers, Bards, Nobles, Tax Collectors, Diplomats, Brewers, Jewelcrafters, Artificers, Runesmiths, Beast Tamers, Hunters, Scribes, Sailors, and Royal Court Officials.
- **Multi-Tier LOD (Level of Detail):**
  - **Tier 1 (Active / On-Screen):** Full sprite rendering, utility AI, real-time movement, conversation, and combat.
  - **Tier 2 (Regional / Same Territory):** Lightweight schedule state machine and relationship/economy updates.
  - **Tier 3 (World / Distant Settlements):** Statistical & overnight simulation (births, marriages, aging, trade caravans, political shifts).
- **Utility AI:** NPCs evaluate needs (rest, work, hunger, social, safety, ambition) and world context dynamically rather than rigid single-track scripts.
- **Multi-Layered Dialogue System:** Combines personality traits, race/profession, social rank, relationship affinity, recent local rumors, seasonal events, weather, and player reputation.
- **Royalty & 7-Tier Social Hierarchy:**
  1. Vagrant / Outcast
  2. Commoner / Peasant
  3. Artisan / Guild Member
  4. Merchant / Landowner
  5. Knight / Magus / Minor Official
  6. Noble / Baron / Regional Lord
  7. Royalty / Sovereign Crown

---

## 6. Living World Life, Economy & Fantasy Systems

- **Real Supply-and-Demand Economy:** Local village inventories, seasonal harvests, caravan routes, scarcity spikes, craft value chains, and regional taxation.
- **Multi-Generational Families:** Courtship, marriage, children growing up, inheritance, family homesteads, and generational continuity across decades.
- **Farming, Livestock, Pets & Mounts:** Seasonal crops (28-day cycles), soil quality, irrigation, barns/coops, livestock produce, loyal companion pets, and breedable/trainable mounts.
- **Magic System — 100+ Spells across 7 Arcane Schools:**
  1. **Pyromancy** (Flame, heat, forge & ember arts)
  2. **Hydromancy & Cryomancy** (Water, frost, irrigation & tides)
  3. **Aeromancy & Stormcraft** (Wind, lightning, swiftness)
  4. **Geomancy & Verdancy** (Earth, stone, flora & harvest blessings)
  5. **Luminomancy** (Light, wards, restoration, purification)
  6. **Umbramancy** (Shadow, stealth, bindings, hexes)
  7. **Aethermancy / Chronospace** (Telekinesis, barriers, waystone resonance, arcane bolts)
- **Enchanted & Magical Weapons:** Elemental infusions, runic sockets, durability/maintenance, and legendary artifacts.
- **Readable Grimoires (`GrimoireId`):** Actual in-game illustrated/readable spellbooks acquired via:
  - Arcane shops & traveling bookbinders
  - Guild libraries & rank promotions
  - Apprenticeship under master mages
  - Dungeon vaults & ancient ruins
- **Real-Time Action Combat (NO Turn-Based):**
  - Fluid top-down movement, directional melee swings, dodge/dash with i-frames, stamina & mana management, live spell aiming, projectile collisions, and elemental interactions.
- **Procedural World Dungeons (Rank F – S):**
  - Dynamically spawn across wilderness regions with themed biomes, traps, puzzles, boss encounters, and loot tables scaled from **Rank F** (goblin cellars) to **Rank S** (ancient abyssal citadels).
- **Guilds & Quests (Rank F – Mythic):**
  - Joinable Adventurer, Mage, Merchant, and Artisan guilds.
  - Dynamic contracts from Guild Boards and individual NPCs spanning ranks **F, E, D, C, B, A, S, and Mythic**.
- **Late-Game Great Calamities (Year 5+ Guard):**
  - **Years 1–4: 0% chance** — guaranteed peaceful early/mid-game growth and exploration.
  - **Year 5+:** Rare world-shaking events preceded by multi-week omens, NPC rumors, weather anomalies, and optional heroic countermeasures.

---

## 7. 15-Phase Master Roadmap (Phase 0 – Phase 14)

| Phase | Name | Core Deliverables |
| :---: | :--- | :--- |
| **0** | Project Bootstrap, Master GDD V3 & Rules | Vite + React + TS Strict + Tailwind + Zustand + Zod + IDB + Vitest; `MASTER_GDD.md`, `DEVELOPMENT_STATUS.md`, `.agents/rules/living-world-rules.md`; Core Skeleton (`SeededRNG`, `SimulationClock`, `EventBus`, `SimulationEngine`, Branded IDs); Cozy HUD shell + tests |
| **1** | World Generation & 6-Tier Atlas | Deterministic world seed generator, 6-tier spatial hierarchy, 60–100+ named settlements, biomes, road networks, Arcane Waystones |
| **2** | 3-Ring Chunk Streaming & Canvas 2D Renderer | HTML5 Canvas 2D pixel-art tile renderer, camera smoothing, 3-Ring chunk loader/unloader, day/night lighting & seasonal palette transitions |
| **3** | Player Avatar, Movement, Input & Touch/iPad Controls | Top-down 8-way movement, collision, action abstraction (Keyboard + Mouse + iPad virtual joystick/buttons), interaction prompts |
| **4** | Farming, Weather, Crops & Homestead | Tilling, watering, 28-day seasonal crops, weather forecast, farm buildings, overnight crop simulation, sleep-in-bed loop |
| **5** | Livestock, Companion Pets & Mounts | Barns/coops, animal care & produce, loyal pets, mount riding/stabling, road speed boosts, Arcane Waystone fast travel |
| **6** | Population LOD, 6 Races, 35+ Professions & Utility AI | Multi-tier LOD engine, 6 races, 35+ professions, Utility AI daily routines, overnight demographic ticks |
| **7** | Layered Dialogue, Relationships & Multi-Gen Families | Context-aware dialogue trees, affinity, gifting, romance, marriage, children, aging, and family inheritance |
| **8** | Living Economy, Shops, Crafting & Trade Caravans | Supply/demand pricing, village inventories, blacksmithing/alchemy/cooking/enchanting, inter-village caravans |
| **9** | Real-Time Action Combat (Melee & Equipment) | Directional melee attacks, combos, dodge roll, hitboxes, stamina, enchanted weapons, enemy AI, combat feedback |
| **10** | Magic System (100+ Spells, 7 Schools) & Readable Grimoires | Spellcasting engine, mana/cooldowns, 100+ spells across 7 schools, readable Grimoire UI, apprenticeships & spell discovery |
| **11** | Procedural Dungeons (F–S) & Wilderness Encounters | Procedural dungeon generation across map, F–S difficulty tiers, traps, bosses, loot chests, dungeon collapse/respawn |
| **12** | Guilds, Social Hierarchy (7 Tiers), Royalty & Quests (F–Mythic) | Joinable guilds, rank exams, dynamic F–Mythic contracts (Guild + NPC), 7-tier nobility progression & royal court politics |
| **13** | Late-Game Great Calamities (Year 5+), Omens & World Chronicle | Year 1–4 hard zero guard, Year 5+ rare calamities with foreshadowing omens, world history chronicle & legacy records |
| **14** | Persistence (IndexedDB + Zod), Audio, Polish & Balance | Morning autosave + manual slots, schema migrations, procedural/cozy audio & SFX, performance profiling, iPad/desktop polish |
