import { Season } from '@/core';
import { RelationshipTag } from '@/data/schemas/npcPhase3Schema';
import { GiftReactionTier } from '@/simulation/npc/PersonalitySystem';
import { VoiceRegister } from '@/simulation/dialogue/VoiceMatrix';
import { SettlementType } from '@/world/types';
import { DialogueTemplateItem } from '@/data/definitions/dialogueBanks/greetingsBank';

export const SEASON_LINES: Record<Season, readonly DialogueTemplateItem[]> = {
  Spring: [
    { id: 'sea:spr:1', text: 'Spring blossoms make even the oldest stone walls look fresh again.' },
    { id: 'sea:spr:2', text: 'Planting season always fills the air with damp earth and quiet hope.' },
    { id: 'sea:spr:3', text: 'The thaw opened the mountain tracks right on schedule this year.' },
  ],
  Summer: [
    { id: 'sea:sum:1', text: 'Long sunlit Summer days stretch out like golden honey.' },
    { id: 'sea:sum:2', text: 'Meadow cicadas are singing loud—good sign for a strong harvest ahead.' },
    { id: 'sea:sum:3', text: 'Keep cool water handy; afternoon sun beats steady on the cobbles.' },
  ],
  Autumn: [
    { id: 'sea:aut:1', text: 'Autumn leaves drift across the lanes while every barn fills to the rafters.' },
    { id: 'sea:aut:2', text: 'Crisp cider weather—folk start stocking firewood and wool before frost.' },
    { id: 'sea:aut:3', text: 'Amber sunsets make {town} glow like a painted lantern.' },
  ],
  Winter: [
    { id: 'sea:win:1', text: 'Winter frost hushes the roads, making hearth-fires twice as welcoming.' },
    { id: 'sea:win:2', text: 'Snow turns the rooftops silver, though caravans have to bundle tight.' },
    { id: 'sea:win:3', text: 'Quiet Winter evenings are built for warm stew, old stories, and mending gear.' },
  ],
};

export function getWeatherCommentPool(weatherName: string): readonly DialogueTemplateItem[] {
  const lower = weatherName.toLowerCase();
  if (lower.includes('drizzle') || lower.includes('rain') || lower.includes('thunder')) {
    return [
      { id: 'wx:rain:1', text: 'This "{weather}" keeps the crops drinking deep, even if it muddies our boots.' },
      { id: 'wx:rain:2', text: 'With "{weather}" overhead, folk gather closer under the eaves and inn rafters.' },
    ];
  }
  if (lower.includes('snow') || lower.includes('frost') || lower.includes('chill')) {
    return [
      { id: 'wx:cold:1', text: 'Biting "{weather}" out there—glad for thick wool and a glowing hearth.' },
      { id: 'wx:cold:2', text: 'Under "{weather}", breath hangs white in the air across {town}.' },
    ];
  }
  if (lower.includes('mist') || lower.includes('wind') || lower.includes('breeze')) {
    return [
      { id: 'wx:wind:1', text: 'Feels brisk with "{weather}" sweeping through {region} today.' },
      { id: 'wx:wind:2', text: 'I love a day of "{weather}"—carries the scent of pine and hearthsmoke miles away.' },
    ];
  }
  return [
    { id: 'wx:clear:1', text: 'Fine "{weather}" like this makes every errand down the road a joy.' },
    { id: 'wx:clear:2', text: 'Could not ask for kinder skies than "{weather}" over {town}.' },
  ];
}

export const FORECAST_CLAUSES: readonly DialogueTemplateItem[] = [
  { id: 'fc:1', text: 'Sky-watchers expect "{tomorrowWeather}" by tomorrow morning.' },
  { id: 'fc:2', text: 'My joints tell me tomorrow will turn toward "{tomorrowWeather}".' },
  { id: 'fc:3', text: 'If the evening clouds hold true, plan for "{tomorrowWeather}" tomorrow.' },
];

export const RUMOR_TEMPLATES: readonly DialogueTemplateItem[] = [
  {
    id: 'rum:market:1',
    text: 'Word around the {town} stalls is that {specialty} is trading around {priceGold}g right now ({marketTrend}).',
  },
  {
    id: 'rum:market:2',
    text: 'Merchants passing through {town} were haggling briskly over {specialty}—going for roughly {priceGold}g ({marketTrend}).',
  },
  {
    id: 'rum:dungeon:1',
    text: 'Scouts warned the inn last night about {dungeon} ({dungeonDist} tiles off, Rank {dungeonRank})—strange echoes drifting out after dusk.',
  },
  {
    id: 'rum:dungeon:2',
    text: 'Adventurers have been swapping sketches of {dungeon}, a Rank {dungeonRank} delve roughly {dungeonDist} tiles from {town}.',
  },
  {
    id: 'rum:caravan:1',
    text: 'A caravan heading between {town} and {neighborTown} brought fresh spices and tales from across {region}.',
  },
  {
    id: 'rum:waystone:1',
    text: 'Travelers swear the old Arcane Waystones pulse brighter during {season}—once attuned by touch, they link distant towns in a heartbeat.',
  },
  {
    id: 'rum:peace:1',
    text: 'Elders note the skies have been mercifully calm—not a whisper of any dark omen in our peaceful early years.',
  },
  {
    id: 'rum:rep:1',
    text: 'Folk around {town} currently know you as "{repLabel}"—keep helping neighbors and word will travel all the way to the capital.',
  },
];

export const REGION_LORE_BANK: Record<string, readonly DialogueTemplateItem[]> = {
  'Greenvale Heartland': [
    {
      id: 'lore:greenvale:1',
      text: 'Greenvale Heartland was the first valley settled after the Age of Waystones—its crossroads link nearly every trade highway on Aethelgard.',
    },
    {
      id: 'lore:greenvale:2',
      text: 'Old ballads say the Golden Orchard Pact was signed beneath an oak right here in Greenvale, swearing peace among farmers and guilds.',
    },
    {
      id: 'lore:greenvale:3',
      text: 'Between the gentle meadows and Silverrun River, Greenvale feeds half the continent whenever winter bites hard north.',
    },
  ],
  'Eldoria Whisperwoods': [
    {
      id: 'lore:eldoria:1',
      text: 'The canopy of Eldoria Whisperwoods predates the oldest crowns—Elven wood-singers shaped living bridges without felling a single trunk.',
    },
    {
      id: 'lore:eldoria:2',
      text: 'Lantern moths gather over Whisperbrook every Spring; elders believe they mark buried sylvan shrines.',
    },
    {
      id: 'lore:eldoria:3',
      text: 'Travelers who respect the moss trails find Eldoria generous with rare herbs and quiet shelter.',
    },
  ],
  'Frostpeak Highlands': [
    {
      id: 'lore:frostpeak:1',
      text: 'Dwarven clans carved the first stone roads across Frostpeak Highlands using mithril wedges and glacier-fed bellows.',
    },
    {
      id: 'lore:frostpeak:2',
      text: 'Even in high Summer, the Frostspine peaks gleam white—miners call them the Crown of Winter.',
    },
    {
      id: 'lore:frostpeak:3',
      text: 'Every mountain hold keeps an eternal hearth brazier lit so lost travelers can spot sanctuary through snow squalls.',
    },
  ],
  'Ashenlands Rim': [
    {
      id: 'lore:ashenlands:1',
      text: 'Volcanic ridges of the Ashenlands yield obsidian edges keener than ordinary steel—Orcish smiths turned harsh rock into proud strongholds.',
    },
    {
      id: 'lore:ashenlands:2',
      text: 'Ashcrest Caldera sleeps quietly these centuries, yet its warm vents melt frost off forge roofs even in deep Winter.',
    },
    {
      id: 'lore:ashenlands:3',
      text: 'Border forts along the Rim were raised to guard caravan passes and watch the frontier delves.',
    },
  ],
  'Silver Coast': [
    {
      id: 'lore:silvercoast:1',
      text: 'Silver Coast earned its name from moonlit tides shimmering across pearl shoals and lantern-lit harbor quays.',
    },
    {
      id: 'lore:silvercoast:2',
      text: 'Shipwrights here built the first swift packet vessels crossing the strait to Mystvale Isle.',
    },
    {
      id: 'lore:silvercoast:3',
      text: 'Every Port City keeps twin bell-towers to guide fishing skiffs home whenever coastal mist rolls in.',
    },
  ],
  'Arcane Highlands': [
    {
      id: 'lore:arcane:1',
      text: 'Across Mystvale’s Arcane Highlands, crystal-veined plateaus channel natural ley-lines directly into Mage Enclave spires.',
    },
    {
      id: 'lore:arcane:2',
      text: 'Ancient Bloodline scholars founded the first grimoire vaults here, preserving spells across all seven arcane schools.',
    },
    {
      id: 'lore:arcane:3',
      text: 'On clear nights, Leywater Stream reflects faint violet arcs from the stones beneath its bed.',
    },
  ],
  'Sunreach Isles': [
    {
      id: 'lore:sunreach:1',
      text: 'Sunreach Isles sit at the warm southern curve of Mystvale, prized by Beastfolk navigators for sheltered coves and spice winds.',
    },
    {
      id: 'lore:sunreach:2',
      text: 'Sea routes linking Sunreach to mainland Silver Coast have never once closed since the harbor beacons were lit.',
    },
    {
      id: 'lore:sunreach:3',
      text: 'Sailors carve tiny tide-charms from driftwood here before setting out on long crossings.',
    },
  ],
};

export const SETTLEMENT_TYPE_LORE: Record<SettlementType, string> = {
  FarmingVillage: '{town} grew around rich homestead plots and neighborly harvest sharing.',
  LoggingCamp: '{town} began as a timber-felling lodge supplying beams to neighboring valleys.',
  MiningOutpost: '{town} was founded right above a stubborn ore seam by hardy prospectors.',
  FishingHamlet: '{town} lives by the tide chart, salt racks, and morning harbor boats.',
  MageEnclave: '{town} gathers arcane researchers around its spire and quiet library halls.',
  TradeTown: '{town} thrives at a busy road junction where caravans swap wares and news.',
  BorderFort: '{town} stands watch on the frontier roads with stout walls and steady garrisons.',
  PortCity: '{town} anchors sea trade across both continents with bustling docks and warehouses.',
  RoyalCapital: '{town} is the grand seat of the Crown, uniting guilds, palaces, and ancient lore.',
};

export const ASK_ABOUT_OTHERS_TEMPLATES: Record<RelationshipTag, readonly DialogueTemplateItem[]> = {
  Family: [
    {
      id: 'oth:fam:1',
      text: '{otherName} ({otherOcc}) is family to me—we share the same hearth and look out for one another no matter the season.',
    },
    {
      id: 'oth:fam:2',
      text: 'You are asking about {otherName}? Kin through and through! Hardworking as a {otherOcc}, though I still remind them not to stay up past midnight.',
    },
  ],
  CloseFriend: [
    {
      id: 'oth:cf:1',
      text: '{otherName} is one of my closest friends in {town}. As a {otherOcc}, they always give honest effort and warm company.',
    },
    {
      id: 'oth:cf:2',
      text: 'If you ever need someone dependable, speak to {otherName} the {otherOcc}—we have shared many an evening by the inn fire.',
    },
  ],
  Friend: [
    {
      id: 'oth:fr:1',
      text: 'I get along well with {otherName}! Good {otherOcc}, and always ready for a quick chat in the square.',
    },
    {
      id: 'oth:fr:2',
      text: '{otherName} brings fine spirit to {town}. You can usually spot them around their {otherOcc} work.',
    },
  ],
  Partner: [
    {
      id: 'oth:pt:1',
      text: '{otherName} means the world to me—every busy day feels lighter knowing we share a home.',
    },
  ],
  Colleague: [
    {
      id: 'oth:col:1',
      text: 'I work alongside {otherName} ({otherOcc}) most days—solid partner when the rush hits {town}.',
    },
    {
      id: 'oth:col:2',
      text: '{otherName} knows their trade as a {otherOcc}. We keep our shifts moving without stepping on each other’s heels.',
    },
  ],
  Master: [
    {
      id: 'oth:mas:1',
      text: '{otherName} taught me half of what I know about the {otherOcc} craft—strict eyes, yet fair to the core.',
    },
  ],
  Disciple: [
    {
      id: 'oth:dis:1',
      text: 'I have been mentoring {otherName} as a {otherOcc}. Promising hands—give them a few more seasons and they will shine.',
    },
  ],
  Rival: [
    {
      id: 'oth:riv:1',
      text: 'Hmph... {otherName} the {otherOcc}? Capable enough, I suppose, though we clash over how things ought to be run in {town}.',
    },
    {
      id: 'oth:riv:2',
      text: 'Between us, {otherName} and I have a bit of a rivalry going. Keeps us both sharp, even if they test my patience!',
    },
  ],
};

export const GIFT_REACTION_BY_REGISTER: Record<
  VoiceRegister,
  Record<GiftReactionTier, readonly DialogueTemplateItem[]>
> = {
  noble_archaic: {
    loved: [
      { id: 'gf:noble:lov:1', text: 'Exquisite! {item} of this caliber—you possess rare taste, {addr}. I shall remember this gesture fondly.' },
    ],
    liked: [
      { id: 'gf:noble:lik:1', text: 'A most considerate offering of {item}, {addr}. You have my sincere thanks.' },
    ],
    neutral: [
      { id: 'gf:noble:neu:1', text: 'Why thank you, {addr}. I shall have {item} set aside properly.' },
    ],
    disliked: [
      { id: 'gf:noble:dis:1', text: 'Surely you jest, {addr}? {item} is hardly suitable company for my desk.' },
    ],
  },
  mystic_serene: {
    loved: [
      { id: 'gf:mystic:lov:1', text: 'Oh... {item}! My heart lifts at the very sight of it, {addr}. This memory will linger long.' },
    ],
    liked: [
      { id: 'gf:mystic:lik:1', text: 'What gentle thoughtfulness—{item} brings calm warmth to my day, {addr}.' },
    ],
    neutral: [
      { id: 'gf:mystic:neu:1', text: 'I receive {item} with gratitude, {addr}. Kindness always carries its own light.' },
    ],
    disliked: [
      { id: 'gf:mystic:dis:1', text: 'Forgive me, {addr}, yet {item} unsettles my senses. Perhaps someone else has use for it.' },
    ],
  },
  gruff_blunt: {
    loved: [
      { id: 'gf:gruff:lov:1', text: 'By the forge—{item}?! Now THAT is a gift with real backbone, {addr}! Won’t forget this!' },
    ],
    liked: [
      { id: 'gf:gruff:lik:1', text: 'Hah, {item}! Practical and solid—just how I like things. Thanks, {addr}.' },
    ],
    neutral: [
      { id: 'gf:gruff:neu:1', text: 'Eh, {item}? Alright, appreciate the thought, {addr}.' },
    ],
    disliked: [
      { id: 'gf:gruff:dis:1', text: 'Ugh, {item}? What am I supposed to do with junk like this, {addr}?' },
    ],
  },
  mercantile_persuasive: {
    loved: [
      { id: 'gf:merch:lov:1', text: 'Whoa—genuine {item}! You know the exact way to brighten a merchant’s ledger, {addr}! Best day all week!' },
    ],
    liked: [
      { id: 'gf:merch:lik:1', text: 'Fine choice with {item}, {addr}! Always a pleasure dealing with someone so sharp.' },
    ],
    neutral: [
      { id: 'gf:merch:neu:1', text: 'Well, {item} is always handy to have around—much obliged, {addr}.' },
    ],
    disliked: [
      { id: 'gf:merch:dis:1', text: 'Oof... {item}? Couldn’t move that for half a copper, {addr}. Let’s forget you offered it.' },
    ],
  },
  streetwise_guarded: {
    loved: [
      { id: 'gf:street:lov:1', text: 'Heh... {item}. You actually did your homework on me, {addr}. Alright—you just earned real credit.' },
    ],
    liked: [
      { id: 'gf:street:lik:1', text: 'Not bad at all—{item} comes in handy. Appreciate it, {addr}.' },
    ],
    neutral: [
      { id: 'gf:street:neu:1', text: '{item}, huh? Sure, I will pocket it. Thanks.' },
    ],
    disliked: [
      { id: 'gf:street:dis:1', text: 'Are you trying to insult me with {item}, {addr}? Take it back before my mood sours.' },
    ],
  },
  martial_crisp: {
    loved: [
      { id: 'gf:martial:lov:1', text: 'Outstanding—{item}! You have my deep respect and gratitude, {addr}. I will put this to proud use.' },
    ],
    liked: [
      { id: 'gf:martial:lik:1', text: 'Solid supplies! {item} is always welcome on watch, {addr}. Thank you.' },
    ],
    neutral: [
      { id: 'gf:martial:neu:1', text: 'Thank you for {item}, {addr}. Kind of you to share.' },
    ],
    disliked: [
      { id: 'gf:martial:dis:1', text: '{item} is dead weight on a patrol, {addr}. Please keep it.' },
    ],
  },
  scholarly_measured: {
    loved: [
      { id: 'gf:scholar:lov:1', text: 'Remarkable! {item}—precisely what I have been longing to study, {addr}! I shall note this in my journal.' },
    ],
    liked: [
      { id: 'gf:scholar:lik:1', text: 'How delightful—{item} is a most useful addition, {addr}. Many thanks.' },
    ],
    neutral: [
      { id: 'gf:scholar:neu:1', text: 'Ah, {item}. Thoughtful of you to bring it by, {addr}.' },
    ],
    disliked: [
      { id: 'gf:scholar:dis:1', text: 'Oh dear... {item} would ruin my manuscripts, {addr}. I must decline.' },
    ],
  },
  youthful_bright: {
    loved: [
      { id: 'gf:youth:lov:1', text: 'NO WAY!! {item}?! That is literally my favorite thing ever, {addr}! Thank you!!' },
    ],
    liked: [
      { id: 'gf:youth:lik:1', text: 'Ooh, {item}! Awesome, thanks a ton, {addr}!' },
    ],
    neutral: [
      { id: 'gf:youth:neu:1', text: 'Oh, neat—{item}! Thanks for thinking of me, {addr}!' },
    ],
    disliked: [
      { id: 'gf:youth:dis:1', text: 'Eww, {item}?! No thanks, {addr}, that is totally gross!' },
    ],
  },
  folksy_warm: {
    loved: [
      { id: 'gf:folksy:lov:1', text: 'Oh bless your heart, {addr}—{item}! You remembered my absolute favorite! I will treasure this!' },
    ],
    liked: [
      { id: 'gf:folksy:lik:1', text: 'Well isn’t that sweet—{item}! You really know how to brighten a neighbor’s day, {addr}.' },
    ],
    neutral: [
      { id: 'gf:folksy:neu:1', text: 'Why thank you kindly for {item}, {addr}! Always nice to receive a little gesture.' },
    ],
    disliked: [
      { id: 'gf:folksy:dis:1', text: 'Oh dear... {item}? I know you meant well, {addr}, though I really can’t stand the stuff.' },
    ],
  },
};
