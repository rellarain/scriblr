"""The dictionary's starter English set (the four consoles, R7: docs/requirements/aui-v1.md, The dictionary): the parts of speech, a word list, the
phrase types and the clause rules a new install starts with. The admin edits it all on AUI > Configuration > Dictionary.

The closed word classes (articles, determiners, pronouns, prepositions, conjunctions, helping verbs) are given in full; the open ones (nouns, verbs,
adjectives, adverbs) as common words, with their regular forms made here (a noun's plural; a verb's -s, -ed and -ing forms, and the irregular past
forms listed). A word may take several parts of speech: the phrase rules pick the one that fits. A word not in the dictionary has no part of speech.
"""

from __future__ import annotations

# The parts of speech, in the order the editor lists them.
PARTS: list[tuple[str, str]] = [
    ("noun", "noun"),
    ("pronoun", "pronoun"),
    ("verb", "verb"),
    ("helpingVerb", "helping verb"),
    ("adjective", "adjective"),
    ("adverb", "adverb"),
    ("article", "article"),
    ("determiner", "determiner"),
    ("preposition", "preposition"),
    ("coordConj", "coordinating conjunction"),
    ("subConj", "subordinating conjunction"),
    ("interjection", "interjection"),
    ("number", "number"),
]

_CLOSED: dict[str, str] = {
    "article": "a an the",
    "determiner": "this that these those my your his her its our their whose which what each every either neither some any no all both "
    "few many much more most several such another other enough",
    "pronoun": "i me you he him she her it we us they them myself yourself himself herself itself ourselves yourselves themselves mine yours "
    "hers ours theirs who whom whose which what that this these those someone somebody something anyone anybody anything everyone "
    "everybody everything no-one nobody nothing one none each either neither all both few many several some",
    "preposition": "about above across after against along amid among around as at before behind below beneath beside besides between beyond "
    "but by concerning despite down during except for from in inside into like near of off on onto opposite out outside over past "
    "per round since than through throughout till to toward towards under underneath unlike until up upon via with within without",
    "coordConj": "and but or nor for so yet",
    "subConj": "after although as because before if lest once since than that though till unless until when whenever where whereas wherever "
    "whether while why how",
    "helpingVerb": "am is are was were be been being have has had having do does did shall should will would may might must can could "
    "ought",
    "interjection": "oh ah alas hey hello yes no well wow ouch hush oops hmm",
    "number": "zero one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred thousand million first "
    "second third fourth fifth last",
}

_NOUNS = (
    "time year day night morning evening week month hour minute moment life world house home room door window wall floor roof stair garden "
    "orchard tree apple leaf branch root field road path street town city village country land sea river lake water shore harbor harbour "
    "ship boat sail wind rain snow frost ice fire smoke light dark shadow sun moon star sky cloud storm thunder mountain hill valley forest "
    "wood stone rock sand dust earth ground grass flower seed fruit bread salt wine cup table chair bed fire hearth lamp lantern candle key "
    "lock box bag coin money letter book page word name voice sound song silence story tale dream memory thought mind heart soul body "
    "hand arm leg foot head face eye ear mouth lip tooth hair skin blood bone breath back shoulder finger man woman child boy girl baby "
    "mother father sister brother son daughter wife husband friend enemy stranger king queen lord lady knight soldier keeper farmer "
    "fisherman priest doctor teacher master servant people family crowd army war peace battle sword shield horse dog cat bird fish wolf "
    "bear deer cow sheep goat mouse rat crow raven owl gate fence bridge tower castle church market shop inn cellar kitchen press cart "
    "wheel rope chain iron gold silver glass paper ink pen thread cloth coat cloak dress shoe hat ring cup plate knife bottle barrel "
    "bucket basket ladder axe hammer nail tool work job task game way end beginning start part piece side edge corner top bottom middle "
    "line point place space thing matter question answer reason idea plan hope fear joy anger love hate grief pain truth lie secret "
    "promise debt price cost tithe ledger law rule power force strength fault chance luck fate death birth age winter spring summer "
    "autumn fall season weather cold heat warmth smell taste touch sight noise step pace road journey trip turn change rest sleep "
    "breakfast dinner supper meal food meat milk egg cheese butter sugar tea coffee"
)
_IRREGULAR_PLURALS = {
    "man": "men", "woman": "women", "child": "children", "foot": "feet", "tooth": "teeth", "mouse": "mice", "sheep": "sheep", "deer": "deer",
    "fish": "fish", "wife": "wives", "knife": "knives", "leaf": "leaves", "wolf": "wolves", "life": "lives", "shelf": "shelves",
    "person": "people",
}

_VERBS = (
    "be have do say go get make know think take see come want look use find give tell work call try ask need feel become leave put mean keep "
    "let begin seem help talk turn start show hear play run move like live believe hold bring happen write provide sit stand lose pay meet "
    "include continue set learn change lead understand watch follow stop create speak read allow add spend grow open walk win offer "
    "remember love consider appear buy wait serve die send expect build stay fall cut reach kill remain suggest raise pass sell require "
    "report decide pull break carry climb close count cover cross cry dance drag draw dress drink drive drop eat enter fear fight fill "
    "fly forget freeze guess hang hate hide hit hope hunt hurry jump kneel knock laugh lie lift listen lock marry miss nod notice own "
    "pick plant pour pray press promise push rain refuse rest return ride ring rise roll rush scream search seize shake shine shiver "
    "shoot shout shut sing sink sleep slide smell smile snap sniff spin spill split spread stare steal step stick sting strike swallow "
    "sweep swim swing taste teach tear thank throw touch travel tremble trust wake wander warn wash wave wear weep whisper wish wonder "
    "worry yell owe freeze thaw crack groan glance answer burn gather harvest pick"
)
_IRREGULAR_PAST = {
    "be": ["was", "were", "been"], "have": ["had"], "do": ["did", "done"], "say": ["said"], "go": ["went", "gone"], "get": ["got", "gotten"],
    "make": ["made"], "know": ["knew", "known"], "think": ["thought"], "take": ["took", "taken"], "see": ["saw", "seen"], "come": ["came"],
    "find": ["found"], "give": ["gave", "given"], "tell": ["told"], "feel": ["felt"], "become": ["became"], "leave": ["left"], "put": ["put"],
    "mean": ["meant"], "keep": ["kept"], "let": ["let"], "begin": ["began", "begun"], "hold": ["held"], "bring": ["brought"], "write": ["wrote", "written"],
    "sit": ["sat"], "stand": ["stood"], "lose": ["lost"], "pay": ["paid"], "meet": ["met"], "set": ["set"], "lead": ["led"],
    "understand": ["understood"], "speak": ["spoke", "spoken"], "read": ["read"], "spend": ["spent"], "grow": ["grew", "grown"], "win": ["won"],
    "buy": ["bought"], "send": ["sent"], "build": ["built"], "fall": ["fell", "fallen"], "cut": ["cut"], "sell": ["sold"], "break": ["broke", "broken"],
    "draw": ["drew", "drawn"], "drink": ["drank", "drunk"], "drive": ["drove", "driven"], "eat": ["ate", "eaten"], "fight": ["fought"],
    "fly": ["flew", "flown"], "forget": ["forgot", "forgotten"], "freeze": ["froze", "frozen"], "hang": ["hung"], "hide": ["hid", "hidden"],
    "hit": ["hit"], "kneel": ["knelt"], "lie": ["lay", "lain"], "ride": ["rode", "ridden"], "ring": ["rang", "rung"], "rise": ["rose", "risen"],
    "run": ["ran"], "shake": ["shook", "shaken"], "shine": ["shone"], "shoot": ["shot"], "shut": ["shut"], "sing": ["sang", "sung"],
    "sink": ["sank", "sunk"], "sleep": ["slept"], "slide": ["slid"], "spin": ["spun"], "split": ["split"], "spread": ["spread"],
    "steal": ["stole", "stolen"], "stick": ["stuck"], "sting": ["stung"], "strike": ["struck"], "sweep": ["swept"], "swim": ["swam", "swum"],
    "swing": ["swung"], "teach": ["taught"], "tear": ["tore", "torn"], "throw": ["threw", "thrown"], "wake": ["woke", "woken"],
    "wear": ["wore", "worn"], "weep": ["wept"], "catch": ["caught"], "seek": ["sought"], "hear": ["heard"],
}
# Verbs whose last consonant doubles before -ed and -ing.
_DOUBLE = {"stop", "drop", "plan", "drag", "nod", "step", "snap", "slip", "grip", "rub", "hug", "beg", "spin", "swim", "run", "sit", "cut",
           "hit", "shut", "put", "let", "set", "begin", "win", "get", "forget", "split"}

_ADJECTIVES = (
    "good new first last long great little own other old right big high different small large next early young important few public bad "
    "same able cold warm hot cool dark light bright pale white black red green blue grey gray brown golden silver wet dry hard soft heavy "
    "deep shallow wide narrow thin thick quiet loud silent still sharp dull clean dirty empty full open closed sweet bitter sour rich poor "
    "strong weak brave afraid frightened tired sick ill dead alive happy sad angry glad sorry kind cruel gentle wild calm strange odd "
    "familiar real true false sure certain clear plain simple whole broken ready late slow fast quick sudden careful careless "
    "beautiful ugly fair lovely pretty grim bare frozen hollow thin tall short near far distant low free fine wise foolish proud humble "
    "lonely busy idle safe dangerous hungry thirsty bitter frosty icy wooden stone cider"
)
_ADVERBS = (
    "not never always often sometimes usually seldom rarely again already almost also even ever just only quite rather really still too "
    "very so then there here now soon today tonight tomorrow yesterday early late away back forward together apart once twice perhaps "
    "maybe indeed instead however therefore thus otherwise anyway somewhere anywhere everywhere nowhere home inside outside upstairs "
    "downstairs abroad ahead behind below above around about almost nearly hardly barely well fast hard straight"
)
# Adjectives whose -ly adverb is made here (quick > quickly, gentle > gently, happy > happily).
_LY_FROM = (
    "quick slow quiet loud sudden careful careless gentle soft hard bright dark clear plain simple strange sharp warm cold bitter sweet "
    "angry sad happy glad brave cruel kind wild calm proud humble lonely silent sure certain real true free wise foolish bare deep heavy "
    "light rough smooth"
)

# The phrase types: each slot names the parts of speech that fill it and how many times ('one', 'optional' = ?, 'many' = *).
PHRASES: list[dict] = [
    {"id": "prepositional", "name": "Prepositional phrase", "position": "any", "slots": [
        {"parts": ["preposition"], "repeat": "one"},
        {"parts": ["article", "determiner"], "repeat": "optional"},
        {"parts": ["adjective"], "repeat": "many"},
        {"parts": ["noun", "pronoun"], "repeat": "one"},
    ]},
    {"id": "verb", "name": "Verb phrase", "position": "any", "slots": [
        {"parts": ["helpingVerb"], "repeat": "many"},
        {"parts": ["verb"], "repeat": "one"},
        {"parts": ["adverb"], "repeat": "optional"},
    ]},
    {"id": "subject", "name": "Subject phrase", "position": "beforeVerb", "slots": [
        {"parts": ["article", "determiner"], "repeat": "optional"},
        {"parts": ["adjective"], "repeat": "many"},
        {"parts": ["noun", "pronoun"], "repeat": "one"},
    ]},
    {"id": "object", "name": "Object phrase", "position": "afterVerb", "slots": [
        {"parts": ["article", "determiner"], "repeat": "optional"},
        {"parts": ["adjective"], "repeat": "many"},
        {"parts": ["noun", "pronoun"], "repeat": "one"},
    ]},
    {"id": "adverbial", "name": "Adverb phrase", "position": "any", "slots": [
        {"parts": ["adverb"], "repeat": "one"},
        {"parts": ["adverb"], "repeat": "one"},
    ]},
]

# Where a clause begins: after these marks, and at these words (the conjunctions, and the relative words that open a clause).
PUNCTUATION: list[str] = [",", ";", ":", "—", "–", "(", ")"]
CONJUNCTIONS: list[str] = [
    "and", "but", "or", "nor", "so", "yet", "because", "although", "though", "while", "whereas", "when", "whenever", "where", "wherever",
    "if", "unless", "since", "until", "till", "after", "before", "once", "as", "that", "which", "who", "whom", "whose", "whether",
]


def _plural(noun: str) -> str:
    if noun in _IRREGULAR_PLURALS:
        return _IRREGULAR_PLURALS[noun]
    if noun.endswith(("s", "x", "z", "ch", "sh")):
        return noun + "es"
    if noun.endswith("y") and noun[-2:-1] not in "aeiou":
        return noun[:-1] + "ies"
    return noun + "s"


def _verb_forms(verb: str) -> list[str]:
    if verb == "be":
        return ["be", "is", "am", "are", "was", "were", "been", "being"]
    if verb == "have":
        return ["have", "has", "had", "having"]
    if verb == "do":
        return ["do", "does", "did", "done", "doing"]
    if verb.endswith(("s", "x", "z", "ch", "sh", "o")):
        third = verb + "es"
    elif verb.endswith("y") and verb[-2] not in "aeiou":
        third = verb[:-1] + "ies"
    else:
        third = verb + "s"
    stem = verb + verb[-1] if verb in _DOUBLE else verb
    if verb.endswith("ie"):
        ing = verb[:-2] + "ying"
    elif verb.endswith("e") and not verb.endswith(("ee", "ye", "oe")):
        ing = verb[:-1] + "ing"
    else:
        ing = stem + "ing"
    if verb.endswith("e"):
        past = [verb + "d"]
    elif verb.endswith("y") and verb[-2] not in "aeiou":
        past = [verb[:-1] + "ied"]
    else:
        past = [stem + "ed"]
    if verb in _IRREGULAR_PAST:
        past = _IRREGULAR_PAST[verb]
    return [verb, third, ing, *past]


def _ly(adjective: str) -> str:
    if adjective.endswith("le"):
        return adjective[:-1] + "y"
    if adjective.endswith("y") and adjective not in {"shy", "sly", "dry"}:
        return adjective[:-1] + "ily"
    if adjective == "true":
        return "truly"
    return adjective + "ly"


def seed_words() -> dict[str, list[str]]:
    words: dict[str, list[str]] = {}

    def add(word: str, part: str) -> None:
        parts = words.setdefault(word, [])
        if part not in parts:
            parts.append(part)

    for part, listed in _CLOSED.items():
        for w in listed.split():
            add(w, part)
    for n in _NOUNS.split():
        add(n, "noun")
        add(_plural(n), "noun")
    for v in _VERBS.split():
        for form in _verb_forms(v):
            add(form, "verb")
    for a in _ADJECTIVES.split():
        add(a, "adjective")
    for a in _ADVERBS.split():
        add(a, "adverb")
    for a in _LY_FROM.split():
        add(_ly(a), "adverb")
    return dict(sorted(words.items()))
