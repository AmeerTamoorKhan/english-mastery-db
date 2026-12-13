// Reference data: word types, concepts, verbs (V1–V5), idioms, phrasal verbs, expressions, curriculum map

export const WORD_TYPES = {
  n:    { label: 'Noun', plural: 'nouns', color: 'var(--c-noun)', q: 'naming word' },
  pn:   { label: 'Pronoun', plural: 'pronouns', color: 'var(--c-pron)', q: 'word that replaces a noun' },
  v:    { label: 'Verb', plural: 'verbs', color: 'var(--c-verb)', q: 'doing or being word' },
  hv:   { label: 'Verb (being/helping)', plural: 'verbs', color: 'var(--c-verb)', q: 'being or helping verb' },
  adj:  { label: 'Adjective', plural: 'adjectives', color: 'var(--c-adj)', q: 'describing word' },
  adv:  { label: 'Adverb', plural: 'adverbs', color: 'var(--c-adv)', q: 'word that tells how, when or where' },
  prep: { label: 'Preposition', plural: 'prepositions', color: 'var(--c-prep)', q: 'position word' },
  art:  { label: 'Article', plural: 'articles', color: 'var(--c-art)', q: 'a, an or the' },
  conj: { label: 'Conjunction', plural: 'conjunctions', color: 'var(--c-conj)', q: 'joining word' },
  int:  { label: 'Interjection', plural: 'interjections', color: 'var(--c-int)', q: 'feeling word' },
};

// concept id -> label + group shown on the knowledge profile
export const CONCEPTS = {
  pos: { label: 'Parts of speech', group: 'Grammar basics' },
  noun: { label: 'Nouns', group: 'Grammar basics' },
  'noun-proper': { label: 'Proper nouns & capitals', group: 'Grammar basics' },
  'noun-plural': { label: 'Plurals', group: 'Grammar basics' },
  pronoun: { label: 'Pronouns', group: 'Grammar basics' },
  verb: { label: 'Verbs', group: 'Grammar basics' },
  'verb-be': { label: 'Am / is / are', group: 'Grammar basics' },
  'verb-forms': { label: 'Verb forms (V1–V5)', group: 'Tenses' },
  adjective: { label: 'Adjectives', group: 'Grammar basics' },
  article: { label: 'Articles (a, an, the)', group: 'Grammar basics' },
  adverb: { label: 'Adverbs', group: 'Grammar basics' },
  preposition: { label: 'Prepositions', group: 'Grammar basics' },
  conjunction: { label: 'Conjunctions', group: 'Grammar basics' },
  'present-simple': { label: 'Present simple', group: 'Tenses' },
  'past-simple': { label: 'Past simple', group: 'Tenses' },
  'past-continuous': { label: 'Past continuous', group: 'Tenses' },
  sentence: { label: 'Building sentences', group: 'Skills' },
  punctuation: { label: 'Capitals & punctuation', group: 'Skills' },
  spelling: { label: 'Spelling', group: 'Skills' },
  vocabulary: { label: 'Vocabulary', group: 'Skills' },
  comprehension: { label: 'Reading comprehension', group: 'Skills' },
  listening: { label: 'Listening', group: 'Skills' },
  speaking: { label: 'Speaking', group: 'Skills' },
  conversation: { label: 'Conversation', group: 'Skills' },
  expressions: { label: 'Expressions', group: 'Skills' },
  writing: { label: 'Writing', group: 'Skills' },
};

// V1 base · V2 past · V3 past participle · V4 -ing · V5 -s
const RAW_VERBS = `be was/were been being is
have had had having has
do did done doing does
go went gone going goes
see saw seen seeing sees
eat ate eaten eating eats
drink drank drunk drinking drinks
come came come coming comes
get got got getting gets
give gave given giving gives
take took taken taking takes
make made made making makes
know knew known knowing knows
think thought thought thinking thinks
say said said saying says
tell told told telling tells
find found found finding finds
lose lost lost losing loses
buy bought bought buying buys
bring brought brought bringing brings
catch caught caught catching catches
teach taught taught teaching teaches
write wrote written writing writes
read read read reading reads
run ran run running runs
swim swam swum swimming swims
sing sang sung singing sings
begin began begun beginning begins
speak spoke spoken speaking speaks
break broke broken breaking breaks
choose chose chosen choosing chooses
forget forgot forgotten forgetting forgets
fly flew flown flying flies
draw drew drawn drawing draws
grow grew grown growing grows
throw threw thrown throwing throws
wear wore worn wearing wears
sleep slept slept sleeping sleeps
keep kept kept keeping keeps
feel felt felt feeling feels
leave left left leaving leaves
meet met met meeting meets
sit sat sat sitting sits
stand stood stood standing stands
understand understood understood understanding understands
hear heard heard hearing hears
pay paid paid paying pays
send sent sent sending sends
spend spent spent spending spends
build built built building builds
hold held held holding holds
ride rode ridden riding rides
drive drove driven driving drives
rise rose risen rising rises
hide hid hidden hiding hides
bite bit bitten biting bites
fall fell fallen falling falls
put put put putting puts
cut cut cut cutting cuts
let let let letting lets
hit hit hit hitting hits
shut shut shut shutting shuts
cost cost cost costing costs
sell sold sold selling sells
win won won winning wins
play played played playing plays
walk walked walked walking walks
jump jumped jumped jumping jumps
look looked looked looking looks
watch watched watched watching watches
want wanted wanted wanting wants
like liked liked liking likes
live lived lived living lives
open opened opened opening opens
close closed closed closing closes
help helped helped helping helps
stop stopped stopped stopping stops
study studied studied studying studies
cry cried cried crying cries
try tried tried trying tries
carry carried carried carrying carries
visit visited visited visiting visits
clean cleaned cleaned cleaning cleans
cook cooked cooked cooking cooks
listen listened listened listening listens
start started started starting starts
finish finished finished finishing finishes`;

export const VERBS = RAW_VERBS.split('\n').map((l) => {
  const [v1, v2, v3, v4, v5] = l.trim().split(/\s+/);
  return { v1, v2, v3, v4, v5, irregular: v2 !== v1 + 'ed' && v2 !== v1 + 'd' && !/ied$|pped$/.test(v2) };
});

export const IDIOMS = [
  { w: 'a piece of cake', m: 'very easy', ex: 'The test was a piece of cake.', k: 'idiom' },
  { w: 'break the ice', m: 'start a conversation with new people', ex: 'He told a joke to break the ice.', k: 'idiom' },
  { w: 'under the weather', m: 'feeling a little ill', ex: "I'm feeling under the weather today.", k: 'idiom' },
  { w: 'over the moon', m: 'extremely happy', ex: 'She was over the moon with her result.', k: 'idiom' },
  { w: 'hit the books', m: 'study hard', ex: 'I have to hit the books tonight.', k: 'idiom' },
  { w: 'once in a blue moon', m: 'very rarely', ex: 'We eat pizza once in a blue moon.', k: 'idiom' },
  { w: 'it\'s raining cats and dogs', m: 'it is raining very heavily', ex: "Take an umbrella – it's raining cats and dogs!", k: 'idiom' },
  { w: 'let the cat out of the bag', m: 'tell a secret by mistake', ex: 'Ali let the cat out of the bag about the party.', k: 'idiom' },
  { w: 'cost an arm and a leg', m: 'be very expensive', ex: 'That bicycle cost an arm and a leg.', k: 'idiom' },
  { w: 'in hot water', m: 'in trouble', ex: 'He was in hot water for being late.', k: 'idiom' },
  { w: 'practice makes perfect', m: 'doing something often makes you good at it', ex: 'Keep reading – practice makes perfect.', k: 'proverb' },
  { w: 'actions speak louder than words', m: 'what you do matters more than what you say', ex: 'Help him – actions speak louder than words.', k: 'proverb' },
  { w: 'better late than never', m: 'it is better to do something late than not at all', ex: 'You finished? Better late than never!', k: 'proverb' },
  { w: 'the early bird catches the worm', m: 'people who start early succeed', ex: 'Wake up early – the early bird catches the worm.', k: 'proverb' },
];

export const PHRASAL = [
  { w: 'wake up', m: 'stop sleeping', ex: 'I wake up at seven.' },
  { w: 'get up', m: 'leave your bed', ex: 'Get up! You are late.' },
  { w: 'look for', m: 'try to find', ex: 'Ali is looking for his cat.' },
  { w: 'look after', m: 'take care of', ex: 'Sara looks after her baby brother.' },
  { w: 'find out', m: 'discover information', ex: 'Let\'s find out where Ginger went.' },
  { w: 'give up', m: 'stop trying', ex: 'Never give up!' },
  { w: 'pick up', m: 'lift something', ex: 'Ali picked up Ginger.' },
  { w: 'put on', m: 'dress in clothes', ex: 'Put on your coat.' },
  { w: 'take off', m: 'remove clothes / leave the ground', ex: 'Take off your shoes. The plane took off.' },
  { w: 'turn on / off', m: 'start / stop a machine', ex: 'Turn off the lights.' },
  { w: 'come back', m: 'return', ex: 'Ginger came back home.' },
  { w: 'run away', m: 'leave quickly to escape', ex: 'The mice ran away.' },
];

export const EXPRESSIONS = [
  { s: 'Agreement', basic: 'I agree.', adv: "I couldn't agree more." },
  { s: 'Disagreement', basic: 'I disagree.', adv: 'I see your point, but I have a different perspective.' },
  { s: 'Happiness', basic: 'I am happy.', adv: "I'm absolutely delighted." },
  { s: 'Surprise', basic: 'Really?', adv: "I wasn't expecting that at all!" },
  { s: 'Apology', basic: 'I am sorry.', adv: 'Please accept my sincere apologies.' },
  { s: 'Gratitude', basic: 'Thank you.', adv: 'I really appreciate your help.' },
  { s: 'Confusion', basic: "I don't understand.", adv: 'Could you clarify what you mean?' },
  { s: 'Request', basic: 'Help me, please.', adv: 'Would you mind giving me a hand?' },
  { s: 'Encouragement', basic: 'Keep trying.', adv: "Don't give up; you're making progress." },
  { s: 'Opinion', basic: 'I think…', adv: 'From my perspective…' },
  { s: 'Uncertainty', basic: "I don't know.", adv: "I'm not entirely sure about that." },
  { s: 'Suggestion', basic: "Let's go.", adv: 'How about we try something different?' },
];

export const CONFUSABLES = [
  { w: 'right / write', m: 'right = correct or the opposite of left · write = make words with a pen' },
  { w: 'sea / see', m: 'sea = big salty water · see = look with your eyes' },
  { w: 'there / their / they\'re', m: 'there = place · their = belongs to them · they\'re = they are' },
  { w: 'its / it\'s', m: 'its = belongs to it · it\'s = it is' },
  { w: 'good / well', m: 'good = adjective (a good singer) · well = adverb (sings well)' },
  { w: 'affect / effect', m: 'affect = verb (to change) · effect = noun (the result)' },
  { w: 'advice / advise', m: 'advice = noun · advise = verb' },
];

// The complete 62-module curriculum (from the course plan). Lessons reference these module numbers.
export const MODULES = [
  ['A', 'Grammar and language foundations', [
    'Parts of Speech', 'Nouns', 'Pronouns', 'Verbs', 'Adjectives', 'Adverbs', 'Prepositions', 'Conjunctions', 'Interjections', 'Articles',
    'Determiners', 'Quantifiers', 'Verb Forms', 'Subject–Verb Agreement', 'Sentence Formation', 'Sentence Types', 'Question Formation', 'Punctuation']],
  ['B', 'Tenses and advanced grammar', [
    'Present Simple', 'Present Continuous', 'Past Simple', 'Past Continuous', 'Future Simple', 'Future Continuous', 'Present Perfect',
    'Present Perfect Continuous', 'Past Perfect', 'Past Perfect Continuous', 'Future Perfect', 'Future Perfect Continuous', 'Mixed Tenses',
    'Modal Verbs', 'Active and Passive Voice', 'Direct and Indirect Speech', 'Phrases', 'Clauses', 'Conditional Sentences',
    'Gerunds and Infinitives', 'Participles', 'Causative Verbs', 'Advanced Grammar', 'Error Correction']],
  ['C', 'Vocabulary and expressions', [
    'Everyday Vocabulary', 'Thematic Vocabulary', 'Synonyms', 'Antonyms', 'Homophones', 'Homonyms and Homographs', 'Prefixes and Suffixes',
    'Word Families', 'Compound Words', 'Phrasal Verbs', 'Collocations', 'Idioms', 'Proverbs', 'Common Expressions', 'Emotional Expressions',
    'Polite Expressions', 'Formal and Informal English', 'Commonly Confused Words', 'Spelling and Word Formation', 'Academic Vocabulary']],
];

export const GRADES = [
  [1, 'Basic parts of speech, nouns, verbs and pronouns', 'Picture stories, introductions and simple expressions'],
  [2, 'Adjectives, articles, plurals and prepositions', 'Family conversations and short descriptions'],
  [3, 'Simple tenses and verb forms', 'Daily routine, school conversations and short stories'],
  [4, 'Continuous tenses, adverbs and conjunctions', 'Storytelling, shopping and everyday dialogues'],
  [5, 'Perfect tenses introduction, modal verbs and agreement', 'Personal experiences, letters and conversations'],
  [6, 'All 12 tense combinations and mixed grammar', 'Travel, problem-solving and descriptive writing'],
  [7, 'Active/passive voice, reported speech and clauses', 'Reporting events, expressing opinions and narratives'],
  [8, 'Conditionals, gerunds, infinitives and phrasal verbs', 'Discussions, mystery stories and persuasive writing'],
  [9, 'Advanced grammar and sentence transformations', 'Formal conversations, debates and presentations'],
  [10, 'Complex sentences, advanced expressions and literary devices', 'Argumentative essays and critical reading'],
  [11, 'Academic grammar, discourse and advanced vocabulary', 'Interviews, analytical writing and research summaries'],
  [12, 'Comprehensive mastery and linguistic accuracy', 'Professional communication, academic writing and advanced debates'],
];
