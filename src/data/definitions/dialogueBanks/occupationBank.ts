import { OccupationCategory, OccupationId } from '@/data/definitions/occupations';
import { DialogueTemplateItem } from '@/data/definitions/dialogueBanks/greetingsBank';

/**
 * Curated occupation-specific Daily Chat lines covering ALL 47 specialized occupations.
 * Combined with voice register, weather, season, emotions, and memories for huge offline diversity.
 */
export const OCCUPATION_DAILY_LINES: Record<OccupationId, readonly DialogueTemplateItem[]> = {
  Farmer: [
    { id: 'occ:Farmer:1', text: 'Turned two fresh furrows before sunup—{season} soil rewards patience.' },
    { id: 'occ:Farmer:2', text: 'Every sprout in {town} needs good water and honest sweat, nothing fancy.' },
    { id: 'occ:Farmer:3', text: 'Checking the loam by hand tells me more about the harvest than any almanac.' },
  ],
  Rancher: [
    { id: 'occ:Rancher:1', text: 'The flock was restless at sunrise, likely smelling a change in the wind.' },
    { id: 'occ:Rancher:2', text: 'Mended three pasture rails today—stubborn livestock always test the weakest post.' },
    { id: 'occ:Rancher:3', text: 'Warm hay and calm voices keep the barn happy through every season.' },
  ],
  Lumberjack: [
    { id: 'occ:Lumberjack:1', text: 'Stacked clean heartwood down by the yard—sharp axes save sore backs.' },
    { id: 'occ:Lumberjack:2', text: 'We only fell mature timber and leave young saplings room to breathe.' },
    { id: 'occ:Lumberjack:3', text: 'Pine sap sticks to everything, though it smells like an honest day’s work.' },
  ],
  CharcoalBurner: [
    { id: 'occ:CharcoalBurner:1', text: 'Tending the kiln takes a patient eye—too much air and you get ash instead of coal.' },
    { id: 'occ:CharcoalBurner:2', text: 'Every smith in {town} depends on a steady mound of clean-burning charcoal.' },
    { id: 'occ:CharcoalBurner:3', text: 'Woodsmoke clings to my cloak so thick even the mosquitoes steer clear.' },
  ],
  Fisher: [
    { id: 'occ:Fisher:1', text: 'Cast my line where the ripples curl slow—silver trout bite best when the air cools.' },
    { id: 'occ:Fisher:2', text: 'Mended the nets twice this week; a snapped knot always loses the biggest catch.' },
    { id: 'occ:Fisher:3', text: 'Water never hurries, and neither should anyone holding a fishing rod.' },
  ],
  Herbalist: [
    { id: 'occ:Herbalist:1', text: 'Pressed fresh silverleaf and meadowroot while the morning moisture still clung to them.' },
    { id: 'occ:Herbalist:2', text: 'Most ailments have a gentle remedy growing right beside the footpath if you know where to look.' },
    { id: 'occ:Herbalist:3', text: 'Drying bundles by the rafters fills the cottage with peppermint and wild thyme.' },
  ],
  Miner: [
    { id: 'occ:Miner:1', text: 'Struck a promising seam of ore deep in the drift—my pick still rings from it.' },
    { id: 'occ:Miner:2', text: 'Good timber shoring and a steady lantern are a miner’s best two friends underground.' },
    { id: 'occ:Miner:3', text: 'Granite dust gets in your beard, your boots, and your stew, yet the veins pay fair.' },
  ],
  Hunter: [
    { id: 'occ:Hunter:1', text: 'Followed fresh tracks past the treeline at dawn—the game moves wider in {season}.' },
    { id: 'occ:Hunter:2', text: 'A clean fletching and a quiet heel mean you come home with dinner instead of excuses.' },
    { id: 'occ:Hunter:3', text: 'I leave plenty for the forest to regrow; take only what the village needs.' },
  ],
  Blacksmith: [
    { id: 'occ:Blacksmith:1', text: 'The forge is glowing cherry-bright today—perfect heat for drawing plowshares and blades.' },
    { id: 'occ:Blacksmith:2', text: 'Listen to the ring of the anvil; steel always sings true when the temper is right.' },
    { id: 'occ:Blacksmith:3', text: 'Three horseshoes, two hinges, and a nicked hatchet before noon—busy bellows keep me warm.' },
  ],
  Armorsmith: [
    { id: 'occ:Armorsmith:1', text: 'Hammered out a fresh pauldrons curve—good plate spreads a blow without slowing your stride.' },
    { id: 'occ:Armorsmith:2', text: 'Folks admire shiny hilts, yet it is riveted mail that brings adventurers home breathing.' },
    { id: 'occ:Armorsmith:3', text: 'Oiling joints against damp air saves twice the rust come {season} storms.' },
  ],
  Carpenter: [
    { id: 'occ:Carpenter:1', text: 'Planed cedar planks smooth as glass—a tight mortise outlasts iron nails.' },
    { id: 'occ:Carpenter:2', text: 'Half the shutters in {town} carry my chisel mark, and not one squeaks in the wind.' },
    { id: 'occ:Carpenter:3', text: 'Measure twice, saw once, and let the grain tell you how it wants to bend.' },
  ],
  Stonemason: [
    { id: 'occ:Stonemason:1', text: 'Dressed new curbing blocks for the square—square corners keep walls standing a century.' },
    { id: 'occ:Stonemason:2', text: 'Lime mortar cures best when you respect the weather and never rush the bed.' },
    { id: 'occ:Stonemason:3', text: 'Wood rots and iron rusts, yet well-laid stone remembers the hands that cut it.' },
  ],
  Tailor: [
    { id: 'occ:Tailor:1', text: 'Basted a lined traveling cloak for the {season} breeze—sturdy stitches matter on long roads.' },
    { id: 'occ:Tailor:2', text: 'Good dye and clean hem-work turn plain wool into something folk wear with pride.' },
    { id: 'occ:Tailor:3', text: 'I can tell how far a traveler has walked just by checking the cuff wear on their sleeves.' },
  ],
  Cobbler: [
    { id: 'occ:Cobbler:1', text: 'Resoled four pairs of muddy boots before midday—everyone walks hard around {town}.' },
    { id: 'occ:Cobbler:2', text: 'Waxed thread and seasoned sole leather keep blisters away on rocky trails.' },
    { id: 'occ:Cobbler:3', text: 'Take care of your boots and your feet will carry you across two continents.' },
  ],
  Baker: [
    { id: 'occ:Baker:1', text: 'Pulled golden sourdough and honey buns from the brick oven while the stars were still out!' },
    { id: 'occ:Baker:2', text: 'Nothing rallies a sleepy neighborhood faster than warm crust drifting down the lane.' },
    { id: 'occ:Baker:3', text: 'My starter dough is older than half the cottages in {town}, and still rises proud.' },
  ],
  Miller: [
    { id: 'occ:Miller:1', text: 'The millstones turned smooth all morning—fine flour without a speck of grit.' },
    { id: 'occ:Miller:2', text: 'You can spot a miller from twenty paces by the white dust on our eyebrows.' },
    { id: 'occ:Miller:3', text: 'When the grain sacks stack high, the whole valley sleeps easier.' },
  ],
  Brewer: [
    { id: 'occ:Brewer:1', text: 'Tapped a fresh cask of spiced cider—crisp on the tongue with a warm oak finish.' },
    { id: 'occ:Brewer:2', text: 'Good brewing is half patience, half clean spring water, and a dash of {season} fruit.' },
    { id: 'occ:Brewer:3', text: 'The tavern folk always know the exact minute a new barrel finishes resting.' },
  ],
  Jeweler: [
    { id: 'occ:Jeweler:1', text: 'Set a tiny garnet into silver filigree—steady breath is worth more than brute force.' },
    { id: 'occ:Jeweler:2', text: 'Every uncut stone hides its true fire until you find the right facet angle.' },
    { id: 'occ:Jeweler:3', text: 'Fine settings hold charms and memories alike; folk treasure what shines.' },
  ],
  TowerMage: [
    { id: 'occ:TowerMage:1', text: 'Calibrated the tower wards at dawn—the local ley-currents feel unusually lucid today.' },
    { id: 'occ:TowerMage:2', text: 'Too many apprentices chase flashy fireballs before mastering basic mana resonance.' },
    { id: 'occ:TowerMage:3', text: 'Grimoires are living conversations across centuries; handle every page with reverence.' },
  ],
  Alchemist: [
    { id: 'occ:Alchemist:1', text: 'Distilled a clean batch of restoration tonic without scorching a single alembic!' },
    { id: 'occ:Alchemist:2', text: 'Alchemy is simply attentive listening to how heat, dew, and root transform one another.' },
    { id: 'occ:Alchemist:3', text: 'Never sniff an unmarked vial before checking its hue—learned that lesson once, never twice.' },
  ],
  Enchanter: [
    { id: 'occ:Enchanter:1', text: 'Etched a gentle warding sigil onto traveler steel—clean rune grooves hold charge twice as long.' },
    { id: 'occ:Enchanter:2', text: 'Starlight ink dries stubbornly in damp air, yet its luminescence is unmatched.' },
    { id: 'occ:Enchanter:3', text: 'An enchanted tool should serve the hand, never overpower the bearer’s will.' },
  ],
  Healer: [
    { id: 'occ:Healer:1', text: 'Tended a sprained wrist and brewed calming chamomile—quiet days at the infirmary are blessings.' },
    { id: 'occ:Healer:2', text: 'Rest and warm broth mend half of what hurried travelers blame on bad luck.' },
    { id: 'occ:Healer:3', text: 'Luminomancy works best alongside gentle hands and compassionate listening.' },
  ],
  Apothecary: [
    { id: 'occ:Apothecary:1', text: 'Ground fresh poultice salves and sorted tincture jars from sunrise until noon.' },
    { id: 'occ:Apothecary:2', text: 'Proper dosage separates a soothing draft from a miserable stomachache.' },
    { id: 'occ:Apothecary:3', text: 'Always pack a spare vial of antivenom if you wander past the outer milestones.' },
  ],
  Cartographer: [
    { id: 'occ:Cartographer:1', text: 'Inked three updated road bends and checked compass bearings toward the neighboring region.' },
    { id: 'occ:Cartographer:2', text: 'A map is never truly finished—rivers shift, settlements grow, and ruins surface.' },
    { id: 'occ:Cartographer:3', text: 'Arcane Waystones make splendid triangulation benchmarks across both continents.' },
  ],
  Scribe: [
    { id: 'occ:Scribe:1', text: 'Copied town deeds and trade charters until my quill nib begged for sharpening.' },
    { id: 'occ:Scribe:2', text: 'Spoken promises fade in a season; crisp parchment preserves justice for generations.' },
    { id: 'occ:Scribe:3', text: 'Keeping the {town} archive tidy means knowing every story worth remembering.' },
  ],
  Scholar: [
    { id: 'occ:Scholar:1', text: 'Cross-referencing older chronicles of {region} turned up three fascinating contradictions.' },
    { id: 'occ:Scholar:2', text: 'History rarely shouts—it hides in boundary stones, folk songs, and trade receipts.' },
    { id: 'occ:Scholar:3', text: 'Do let me know if you uncover ancient inscriptions out in the frontier wilds.' },
  ],
  Grocer: [
    { id: 'occ:Grocer:1', text: 'Arranged fresh crates out front—nothing sells faster than crisp {season} produce.' },
    { id: 'occ:Grocer:2', text: 'Balancing pantry stock across town keeps every hearth fed without waste.' },
    { id: 'occ:Grocer:3', text: 'Fair weights on the scale bring folks back with smiles week after week.' },
  ],
  CaravanMerchant: [
    { id: 'occ:CaravanMerchant:1', text: 'Checked axle grease and pack straps—muddy ruts slow wagons more than steep hills.' },
    { id: 'occ:CaravanMerchant:2', text: 'What fetches copper in one valley sells for silver three towns down the highway!' },
    { id: 'occ:CaravanMerchant:3', text: 'Moving goods between {town} and distant ports keeps the whole realm connected.' },
  ],
  Innkeeper: [
    { id: 'occ:Innkeeper:1', text: 'Fluffed fresh pillows and kept the kettle humming—a weary traveler deserves a warm bed before 02:00.' },
    { id: 'occ:Innkeeper:2', text: 'Everyone drops their guard by the hearth fire; an innkeeper hears the heartbeat of {town}.' },
    { id: 'occ:Innkeeper:3', text: 'Stew pot has been simmering since morning—good broth cures almost any road fatigue.' },
  ],
  Bartender: [
    { id: 'occ:Bartender:1', text: 'Polished tankards and kept the tap crisp—evening crowds always bring the wildest stories.' },
    { id: 'occ:Bartender:2', text: 'Pour steady, listen closely, and break up loud wagers before chairs start flying.' },
    { id: 'occ:Bartender:3', text: 'Half the rumors in {region} pass across my counter before they hit the square.' },
  ],
  Courier: [
    { id: 'occ:Courier:1', text: 'Sealed satchels dry and boots laced tight—dispatches wait for neither rain nor snow.' },
    { id: 'occ:Courier:2', text: 'I know every shortcut and stone bridge between {town} and the neighboring settlements.' },
    { id: 'occ:Courier:3', text: 'Light pack, brisk stride, and never break a wax seal—that is the courier code.' },
  ],
  Banker: [
    { id: 'occ:Banker:1', text: 'Tallied coin chests and credit notes to the last copper—precision inspires public confidence.' },
    { id: 'occ:Banker:2', text: 'Sound reserves cushion {town} whenever caravan schedules run late.' },
    { id: 'occ:Banker:3', text: 'Gold speaks plainly when every ledger column balances cleanly.' },
  ],
  Stablemaster: [
    { id: 'occ:Stablemaster:1', text: 'Curried the mounts and checked every bridle buckle—happy horses run swift on main roads.' },
    { id: 'occ:Stablemaster:2', text: 'Fresh oats, clean straw, and gentle hands earn a steed’s loyalty for life.' },
    { id: 'occ:Stablemaster:3', text: 'Travelers on good mounts cover twice the leagues without wearing down their boots.' },
  ],
  FreelanceAdventurer: [
    { id: 'occ:FreelanceAdventurer:1', text: 'Checked my straps, oiled my gear, and scanned the board for contracts worth the risk.' },
    { id: 'occ:FreelanceAdventurer:2', text: 'No forced orders and no desk—just open horizon, sharp reflexes, and real steel.' },
    { id: 'occ:FreelanceAdventurer:3', text: 'Always keep a dodge step in reserve; standing still in a real fight gets you bruised.' },
  ],
  GuildReceptionist: [
    { id: 'occ:GuildReceptionist:1', text: 'Pinned three fresh regional notices to the guild board—strictly optional work for capable hands.' },
    { id: 'occ:GuildReceptionist:2', text: 'Logging monster sightings and rank promotions keeps our guild chapters coordinated.' },
    { id: 'occ:GuildReceptionist:3', text: 'Whether you seek F-rank errands or higher challenges, accurate records save lives.' },
  ],
  TownGuard: [
    { id: 'occ:TownGuard:1', text: 'Walked the perimeter gates twice—quiet streets mean everyone gets to sleep easy.' },
    { id: 'occ:TownGuard:2', text: 'Keep lanterns burning bright at dusk and petty mischief stays out of {town}.' },
    { id: 'occ:TownGuard:3', text: 'Day watch or night watch, we hold the line so artisans and farmers can thrive.' },
  ],
  RoadPatrol: [
    { id: 'occ:RoadPatrol:1', text: 'Swept the milestone markers along the trade lane—cleared a fallen branch near the bridge.' },
    { id: 'occ:RoadPatrol:2', text: 'Caravans move easier knowing patrol banners ride the stretch between towns.' },
    { id: 'occ:RoadPatrol:3', text: 'A sharp eye spots ambush tracks half a league before trouble starts.' },
  ],
  Knight: [
    { id: 'occ:Knight:1', text: 'Drilled footwork and shield cadence at dawn—chivalry begins with steady self-mastery.' },
    { id: 'occ:Knight:2', text: 'An oath of protection means serving the humblest hamlet as fiercely as the capital.' },
    { id: 'occ:Knight:3', text: 'Honor is weighed in calm judgment, not just how loudly armor gleams.' },
  ],
  Scout: [
    { id: 'occ:Scout:1', text: 'Tracked wind shifts along the ridge—bird calls tell you when something large prowls nearby.' },
    { id: 'occ:Scout:2', text: 'Light boots and keen vantage points keep our patrols two steps ahead.' },
    { id: 'occ:Scout:3', text: 'I mapped three hidden game trails outside {town} before breakfast.' },
  ],
  Royalty: [
    { id: 'occ:Royalty:1', text: 'Reviewed dispatches from all seven regions—a thriving realm rests on prosperous villages.' },
    { id: 'occ:Royalty:2', text: 'The Crown endures only when justice, trade, and scholarship flourish side by side.' },
    { id: 'occ:Royalty:3', text: 'It refreshes the court to speak directly with travelers who walk the realm’s roads.' },
  ],
  NobleLord: [
    { id: 'occ:NobleLord:1', text: 'Overseeing estate charters and regional tariffs demands both foresight and poise.' },
    { id: 'occ:NobleLord:2', text: 'Patronizing fine artisans elevates the prestige of {town} across the continent.' },
    { id: 'occ:NobleLord:3', text: 'Influence is cultivated patiently, much like a grand orchard.' },
  ],
  VillageElder: [
    { id: 'occ:VillageElder:1', text: 'Watched three generations grow under these eaves—every newcomer adds a bright thread to {town}.' },
    { id: 'occ:VillageElder:2', text: 'A village stays whole when neighbors share harvest surpluses and settle quarrels kindly.' },
    { id: 'occ:VillageElder:3', text: 'Take your time here; good roots never hurry to grow.' },
  ],
  TaxCollector: [
    { id: 'occ:TaxCollector:1', text: 'Auditing road tolls and stall dues—bridges and guard lanterns do not pay for themselves.' },
    { id: 'occ:TaxCollector:2', text: 'Nobody cheers when the ledger-box arrives, yet honest tallies keep the realm solvent.' },
    { id: 'occ:TaxCollector:3', text: 'Every receipt stamped and squared—tidy books prevent ugly disputes.' },
  ],
  Gravedigger: [
    { id: 'occ:Gravedigger:1', text: 'Trimmed the moss along the quiet stones—every soul deserves tended earth and respect.' },
    { id: 'occ:Gravedigger:2', text: 'Folk rush through busy squares, yet the churchyard teaches you to cherish every sunlit hour.' },
    { id: 'occ:Gravedigger:3', text: 'Soft soil, lanterns lit at dusk, and not a single hasty word—that is my trade.' },
  ],
  TravelingBard: [
    { id: 'occ:TravelingBard:1', text: 'Tuned my lute strings for tonight’s hearth ballad—{town} deserves a brand-new verse!' },
    { id: 'occ:TravelingBard:2', text: 'Songs outlive stone walls; tell me one true tale and I will carry it three regions away.' },
    { id: 'occ:TravelingBard:3', text: 'Every tavern has a different rhythm, and {season} evenings always call for warm harmony.' },
  ],
  Bandit: [
    { id: 'occ:Bandit:1', text: 'Just passing through {town} with my hood low—nothing to see, nothing to report.' },
    { id: 'occ:Bandit:2', text: 'Hard roads make hard bargains; folk with loose coin straps learn quick enough.' },
    { id: 'occ:Bandit:3', text: 'Guard patrols think they know every ridge path—let them keep thinking that.' },
  ],
  BlackMarketBroker: [
    { id: 'occ:BlackMarketBroker:1', text: 'Rare curiosities find their way to discreet hands when ordinary shops ask too many questions.' },
    { id: 'occ:BlackMarketBroker:2', text: 'Supply, scarcity, and silence—those are the three pillars of real profit.' },
    { id: 'occ:BlackMarketBroker:3', text: 'If you ever seek items absent from public ledgers, remember who keeps an ear to the alleys.' },
  ],
};

/** Phase 9 hook: contextual optional work / favor templates by occupation category */
export const PERSONAL_REQUEST_TEMPLATES: Record<OccupationCategory, readonly DialogueTemplateItem[]> = {
  agriculture_resource: [
    {
      id: 'req:agri:1',
      text: 'No obligation at all, {addr}, yet if you happen across {lovedGift} or fresh seasonal yields around {town}, I would gladly pay fair coin for a hand when work boards open up.',
    },
    {
      id: 'req:agri:2',
      text: 'Whenever you feel like lending a hand—purely optional—checking the outer field fences or gathering wild herbs near {town} would take a weight off my back.',
    },
  ],
  craft_processing: [
    {
      id: 'req:craft:1',
      text: 'I never force anyone’s schedule, {addr}, though a steady courier bringing {lovedGift} or raw materials to my {workplace} would earn my lasting gratitude.',
    },
    {
      id: 'req:craft:2',
      text: 'Got a custom commission queued at the {workplace}. If you ever want optional piecework gathering ore, timber, or dye supplies, check back with me.',
    },
  ],
  magic_scholarship: [
    {
      id: 'req:magic:1',
      text: 'Should your wanderings carry you near {dungeon} or old standing stones, {addr}, bringing back arcane notes or {lovedGift} would aid my research—strictly at your leisure.',
    },
    {
      id: 'req:magic:2',
      text: 'I am cataloging regional phenomena across {region}. No rush whatsoever, yet curious field samples are always welcome at {workplace}.',
    },
  ],
  service_commerce: [
    {
      id: 'req:comm:1',
      text: 'Always looking for reliable folk to run optional parcel deliveries or track down {specialty} shortages between towns—good coin and goodwill when you are interested!',
    },
    {
      id: 'req:comm:2',
      text: 'If you spot {lovedGift} on your travels, {addr}, I could put in a quiet word with local merchants in {town} on your behalf.',
    },
  ],
  adventure_military: [
    {
      id: 'req:mil:1',
      text: 'No forced drafts here, {addr}, yet scouts mention stirring near {dungeon} (Rank {dungeonRank}). Capable hands patrolling the approaches always earn local respect.',
    },
    {
      id: 'req:mil:2',
      text: 'If you ever take optional bounty or escort work from the guild board, bringing spare {lovedGift} or field reports back to {town} helps everyone.',
    },
  ],
  governance_fringe: [
    {
      id: 'req:gov:1',
      text: 'Discrete errands occasionally arise around {town}, {addr}—delivering sealed letters or locating {lovedGift}. Completely optional, yet rewarding for someone trustworthy.',
    },
    {
      id: 'req:gov:2',
      text: 'Keep your ears open for shifts in {region} affairs. Sharing timely word—or rare goods—earns quiet favor in high and low circles alike.',
    },
  ],
};

/** Phase 7 hook: Apprenticeship / Training templates by occupation category */
export const APPRENTICESHIP_TEMPLATES: Record<
  OccupationCategory,
  {
    readonly ready: readonly DialogueTemplateItem[];
    readonly needMoreTrust: readonly DialogueTemplateItem[];
  }
> = {
  agriculture_resource: {
    ready: [
      {
        id: 'app:agri:ok:1',
        text: 'You have earned real trust here, {addr}! As a {occupation}, I can teach you seasonal soil timing, yield-boosting tending, and homestead rhythms whenever formal apprenticeship opens.',
      },
      {
        id: 'app:agri:ok:2',
        text: 'Gladly would I take you under my wing as a fellow {occupation}, {addr}—start by watching how moisture shifts each morning across {town}.',
      },
    ],
    needMoreTrust: [
      {
        id: 'app:agri:wait:1',
        text: 'Interested in the {occupation} craft, {addr}? Build a bit more rapport with me (Heart Tier 3+ or Respect 25+) and I will gladly show you the finer trade secrets.',
      },
    ],
  },
  craft_processing: {
    ready: [
      {
        id: 'app:craft:ok:1',
        text: 'Steady eyes and respectful hands—that is what makes a true {occupation}! When you are ready to apprentice at {workplace}, I will teach you quality tempering and artisan blueprints.',
      },
      {
        id: 'app:craft:ok:2',
        text: 'You have proven your patience, {addr}. My bench at {workplace} has a spot reserved to train you in masterwork {occupation} technique.',
      },
    ],
    needMoreTrust: [
      {
        id: 'app:craft:wait:1',
        text: 'Apprenticing under a {occupation} takes trust, {addr}. Spend time in {town} and raise our bond to Heart Tier 3+, then we will talk tools and mastery.',
      },
    ],
  },
  magic_scholarship: {
    ready: [
      {
        id: 'app:magic:ok:1',
        text: 'Your curiosity resonates cleanly, {addr}. As a {occupation}, I would be honored to mentor your study of arcane schools, spellcasting focus, and readable grimoires.',
      },
      {
        id: 'app:magic:ok:2',
        text: 'Few outsiders earn the patience of {workplace}, {addr}. I can guide you through disciplined mana shaping and lore transcription.',
      },
    ],
    needMoreTrust: [
      {
        id: 'app:magic:wait:1',
        text: 'Arcane and scholarly tutelage is never handed to strangers, {addr}. Deepen our trust to Heart Tier 3+ and bring an open mind, and I will consider mentoring you.',
      },
    ],
  },
  service_commerce: {
    ready: [
      {
        id: 'app:comm:ok:1',
        text: 'You have a natural gift with people, {addr}! I can train you in {occupation} appraisal, supply-and-demand timing, and caravan negotiation.',
      },
    ],
    needMoreTrust: [
      {
        id: 'app:comm:wait:1',
        text: 'Want to learn the ledger arts of a {occupation}? Earn a bit more local standing and Heart Tier 3+ with me first, {addr}, and I will share my trade instincts.',
      },
    ],
  },
  adventure_military: {
    ready: [
      {
        id: 'app:mil:ok:1',
        text: 'You carry yourself well, {addr}. As a {occupation}, I can drill you in live footwork, dodge timing, blade posture, and frontier survival tactics.',
      },
    ],
    needMoreTrust: [
      {
        id: 'app:mil:wait:1',
        text: 'Martial training demands discipline and mutual trust, {addr}. Prove your mettle around {town} (Heart Tier 3+ or Respect 25+) and I will put you through real drills.',
      },
    ],
  },
  governance_fringe: {
    ready: [
      {
        id: 'app:gov:ok:1',
        text: 'You have a rare knack for reading rooms, {addr}. I can tutor you in the subtleties of a {occupation}—diplomacy, leverage, and reading hidden motives.',
      },
    ],
    needMoreTrust: [
      {
        id: 'app:gov:wait:1',
        text: 'My methods as a {occupation} are not shared casually, {addr}. Earn Heart Tier 3+ trust first, and perhaps I will impart a lesson or two.',
      },
    ],
  },
};
