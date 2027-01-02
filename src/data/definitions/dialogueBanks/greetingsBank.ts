import { EmotionKey } from '@/data/schemas/npcPhase3Schema';
import { VoiceRegister } from '@/simulation/dialogue/VoiceMatrix';

export interface DialogueTemplateItem {
  readonly id: string;
  readonly text: string;
}

export type TimeOfDayBand = 'dawn' | 'morning' | 'midday' | 'evening' | 'late_night';

export const REGISTER_GREETINGS: Record<VoiceRegister, readonly DialogueTemplateItem[]> = {
  noble_archaic: [
    { id: 'gr:noble:1', text: 'Ah, {addr}—you arrive with admirable timing in {town}.' },
    { id: 'gr:noble:2', text: 'Do mind your bearing, {addr}, though I grant you a moment of my counsel.' },
    { id: 'gr:noble:3', text: 'A rare pleasure to converse with someone of initiative, {addr}.' },
    { id: 'gr:noble:4', text: 'Well met, {addr}. Even in {town}, proper etiquette elevates the hour.' },
    { id: 'gr:noble:5', text: 'Speak freely, {addr}, provided your words carry weight and courtesy.' },
    { id: 'gr:noble:6', text: 'You catch me between affairs of station, {addr}, yet I shall listen.' },
  ],
  mystic_serene: [
    { id: 'gr:mystic:1', text: 'Peace walk beside you, {addr}; {idiom}, our paths cross cleanly today.' },
    { id: 'gr:mystic:2', text: 'Stillness greets you, {addr}. The air around {town} hums softly.' },
    { id: 'gr:mystic:3', text: 'Welcome, {addr}. Even brief meetings leave ripples across the season.' },
    { id: 'gr:mystic:4', text: 'May clarity guide your steps, {addr}; you wear the dust of open roads.' },
    { id: 'gr:mystic:5', text: 'I sensed footsteps approaching—good tidings to you, {addr}.' },
    { id: 'gr:mystic:6', text: 'Let us share a calm breath together, {addr}, before the hour turns.' },
  ],
  gruff_blunt: [
    { id: 'gr:gruff:1', text: 'Hmph. Good to see steady boots on {town} cobbles, {addr}.' },
    { id: 'gr:gruff:2', text: 'Speak plain, {addr}—I have calluses to earn and little taste for fluff.' },
    { id: 'gr:gruff:3', text: 'Aye, {addr}! {idiom}, you look sturdy enough to pull your weight.' },
    { id: 'gr:gruff:4', text: 'Watch your step round my gear, {addr}, and tell me what brings you.' },
    { id: 'gr:gruff:5', text: 'Well met, {addr}. Short greetings make for long friendships.' },
    { id: 'gr:gruff:6', text: 'You again, {addr}? Good—saves me nodding at silent walls.' },
  ],
  mercantile_persuasive: [
    { id: 'gr:merch:1', text: 'Step right over, {addr}! A sharp eye always spots opportunity in {town}.' },
    { id: 'gr:merch:2', text: 'Fortunate meeting, {addr}! News and coin both travel faster than rumors.' },
    { id: 'gr:merch:3', text: 'Welcome, welcome, {addr}! {idiom}, today smells like a lively ledger.' },
    { id: 'gr:merch:4', text: 'Ah, {addr}—just the face I hoped to see! What brings you past my stall?' },
    { id: 'gr:merch:5', text: 'Good hours to you, {addr}. A fair word costs nothing and pays tenfold.' },
    { id: 'gr:merch:6', text: 'Look who wandered in—{addr}! Pull up a moment and trade a few tales.' },
  ],
  streetwise_guarded: [
    { id: 'gr:street:1', text: 'Easy there, {addr}. Keep your voice low and your eyes sharper than your tongue.' },
    { id: 'gr:street:2', text: 'You walk loud for someone visiting {town}, {addr}. What do you want?' },
    { id: 'gr:street:3', text: 'Hmm... {addr}, is it? Depends on who is asking and who is listening.' },
    { id: 'gr:street:4', text: 'Nothing in {town} is free, {addr}—not even a polite nod, though I will spare one.' },
    { id: 'gr:street:5', text: 'Don’t crowd my blind side, {addr}. Talk quick and talk smart.' },
    { id: 'gr:street:6', text: 'You have an interesting way of turning up, {addr}. Let us see what you know.' },
  ],
  martial_crisp: [
    { id: 'gr:martial:1', text: 'Hail, {addr}. Roads around {town} stay safe through watchful eyes.' },
    { id: 'gr:martial:2', text: 'Stand tall, {addr}. {idiom}, discipline keeps the border steady.' },
    { id: 'gr:martial:3', text: 'Good encounter, {addr}. Report anything unusual you spotted outside the gates.' },
    { id: 'gr:martial:4', text: 'Well met, {addr}. Keep your stance loose and your blade clean.' },
    { id: 'gr:martial:5', text: 'Greetings, {addr}. Always glad to cross paths with capable company.' },
    { id: 'gr:martial:6', text: 'At ease, {addr}. {town} holds firm today—what brings you by?' },
  ],
  scholarly_measured: [
    { id: 'gr:scholar:1', text: 'Ah, greetings, {addr}. I was just noting an intriguing pattern here in {town}.' },
    { id: 'gr:scholar:2', text: 'Good day, {addr}. Firsthand observation beats ten dusty folios.' },
    { id: 'gr:scholar:3', text: 'Welcome, {addr}. {idiom}, every traveler carries fresh evidence of the wider realm.' },
    { id: 'gr:scholar:4', text: 'Pardon the ink on my cuffs, {addr}—do share what you have seen today.' },
    { id: 'gr:scholar:5', text: 'A timely interruption, {addr}; stepping back from my notes clears the mind.' },
    { id: 'gr:scholar:6', text: 'Hello, {addr}. Are you seeking records, curiosities, or simply conversation?' },
  ],
  youthful_bright: [
    { id: 'gr:youth:1', text: 'Oh! Hi there, {addr}! Did you come down the big road into {town}?' },
    { id: 'gr:youth:2', text: 'Hey, {addr}! Everyone around the square has been bustling all day!' },
    { id: 'gr:youth:3', text: 'Whoa, hi {addr}! Have you seen any strange monsters or shiny stones out there?' },
    { id: 'gr:youth:4', text: 'Good to see you, {addr}! {town} feels twice as lively when visitors stop by!' },
    { id: 'gr:youth:5', text: 'Hi {addr}! I bet you have way better stories than my chores today.' },
    { id: 'gr:youth:6', text: 'Heya, {addr}! Want to hear what folks have been buzzing about?' },
  ],
  folksy_warm: [
    { id: 'gr:folksy:1', text: 'Well hello there, {addr}! Nothing warms {town} like a friendly face.' },
    { id: 'gr:folksy:2', text: 'Good to catch you, {addr}! {idiom}, you always bring good cheer.' },
    { id: 'gr:folksy:3', text: 'Come rest your boots a spell, {addr}—plenty of time for a neighborly chat.' },
    { id: 'gr:folksy:4', text: 'Bless the hearth, it is {addr}! How is the road treating you today?' },
    { id: 'gr:folksy:5', text: 'Lovely seeing you around {town}, {addr}. Hope your pack is light and your spirits high.' },
    { id: 'gr:folksy:6', text: 'Hey there, {addr}! Always room for a warm word between errands.' },
  ],
};

export const TIME_OF_DAY_CLAUSES: Record<TimeOfDayBand, readonly DialogueTemplateItem[]> = {
  dawn: [
    { id: 'tod:dawn:1', text: 'The dawn dew has barely lifted off the eaves.' },
    { id: 'tod:dawn:2', text: 'Early risers get the quietest streets and the freshest bread.' },
    { id: 'tod:dawn:3', text: 'First light always sets the tone for the whole day.' },
  ],
  morning: [
    { id: 'tod:morn:1', text: 'Morning bustle is already picking up across the square.' },
    { id: 'tod:morn:2', text: 'Crisp morning hours are best for getting honest work done.' },
    { id: 'tod:morn:3', text: 'Smoke from the morning chimneys smells wonderful today.' },
  ],
  midday: [
    { id: 'tod:mid:1', text: 'High sun makes everyone look forward to a hearty midday bite.' },
    { id: 'tod:mid:2', text: 'The afternoon hum across town is in full swing.' },
    { id: 'tod:mid:3', text: 'Half the day is already behind us, and there is still plenty to do.' },
  ],
  evening: [
    { id: 'tod:eve:1', text: 'Lanterns are starting to flicker on as the evening breeze rolls in.' },
    { id: 'tod:eve:2', text: 'Dusk settles gently over the rooftops once the day’s work slows.' },
    { id: 'tod:eve:3', text: 'Evening is my favorite hour to unwind and trade news.' },
  ],
  late_night: [
    { id: 'tod:late:1', text: 'It is getting awfully late—don’t stay out past 02:00 or exhaustion will floor you.' },
    { id: 'tod:late:2', text: 'Only night owls, watchmen, and stubborn souls walk at this hour.' },
    { id: 'tod:late:3', text: 'The stars are bright tonight, though warm blankets sound wiser soon.' },
  ],
};

export const EMOTION_FLAVOR_LINES: Record<EmotionKey, readonly DialogueTemplateItem[]> = {
  joy: [
    { id: 'emo:joy:1', text: 'Honestly, my spirits could hardly be brighter today!' },
    { id: 'emo:joy:2', text: 'Something about today just puts a spring in my step.' },
  ],
  contentment: [
    { id: 'emo:cont:1', text: 'Things feel steady and peaceful, just the way I like them.' },
    { id: 'emo:cont:2', text: 'I cannot complain—there is quiet comfort in a well-kept routine.' },
  ],
  stress: [
    { id: 'emo:str:1', text: 'My shoulders are knotted tight with everything piled up lately.' },
    { id: 'emo:str:2', text: 'Forgive me if I sound rushed—too many tasks chasing too few hours.' },
  ],
  anger: [
    { id: 'emo:ang:1', text: 'My temper is running a bit short today, so let us keep things straight.' },
    { id: 'emo:ang:2', text: 'Still steaming over a few irritations, if I am honest.' },
  ],
  sadness: [
    { id: 'emo:sad:1', text: 'My heart feels a little heavy today, though company helps.' },
    { id: 'emo:sad:2', text: 'Some days hang quieter and grayer than others.' },
  ],
  fear: [
    { id: 'emo:fear:1', text: 'I keep glancing over my shoulder—the wilds feel uneasy lately.' },
    { id: 'emo:fear:2', text: 'Call me cautious, yet I would rather stay near the lanterns right now.' },
  ],
};

export const REGISTER_FAREWELLS: Record<VoiceRegister, readonly DialogueTemplateItem[]> = {
  noble_archaic: [
    { id: 'fw:noble:1', text: 'Fare you well, {addr}. May your endeavors reflect credit upon {town}.' },
    { id: 'fw:noble:2', text: 'Until we next speak, {addr}. Walk with poise.' },
  ],
  mystic_serene: [
    { id: 'fw:mystic:1', text: 'May the quiet wind carry you softly, {addr}.' },
    { id: 'fw:mystic:2', text: 'Go in peace, {addr}; {idiom}, we shall meet again.' },
  ],
  gruff_blunt: [
    { id: 'fw:gruff:1', text: 'Stay upright out there, {addr}. Back to work for me.' },
    { id: 'fw:gruff:2', text: 'Keep your boots dry and your edge keen, {addr}.' },
  ],
  mercantile_persuasive: [
    { id: 'fw:merch:1', text: 'Safe roads and heavy purses to you, {addr}! Stop by anytime.' },
    { id: 'fw:merch:2', text: 'Pleasure chatting, {addr}—always a good trade exchanging news!' },
  ],
  streetwise_guarded: [
    { id: 'fw:street:1', text: 'Watch the corners, {addr}. We never spoke if anyone asks.' },
    { id: 'fw:street:2', text: 'Keep your coin stitched inside your coat, {addr}. Later.' },
  ],
  martial_crisp: [
    { id: 'fw:martial:1', text: 'Stay vigilant on the roads, {addr}. Safe travels.' },
    { id: 'fw:martial:2', text: 'Strength to your arm, {addr}. Until next watch.' },
  ],
  scholarly_measured: [
    { id: 'fw:scholar:1', text: 'Do bring back any curious observations, {addr}. Farewell.' },
    { id: 'fw:scholar:2', text: 'A most illuminating exchange, {addr}. Good travels.' },
  ],
  youthful_bright: [
    { id: 'fw:youth:1', text: 'Bye, {addr}! Come back with more stories soon!' },
    { id: 'fw:youth:2', text: 'See ya around {town}, {addr}!' },
  ],
  folksy_warm: [
    { id: 'fw:folksy:1', text: 'Take care out there, {addr}, and don’t be a stranger!' },
    { id: 'fw:folksy:2', text: 'Warm hearth and easy miles to you, {addr}!' },
  ],
};
