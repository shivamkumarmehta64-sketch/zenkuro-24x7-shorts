"""Hard content policy guards for original, non-gore anime fight Shorts."""

from __future__ import annotations

import re
from typing import Iterable

# Franchise / IP names blocked to enforce original characters only.
BLOCKED_FRANCHISES = (
    "naruto", "sasuke", "uchiha", "boruto", "shippuden",
    "one piece", "luffy", "zoro", "sanji", "straw hat", "devil fruit",
    "dragon ball", "goku", "vegeta", "saiyan", "gohan", "frieza",
    "bleach", "ichigo", "aizen", "bankai", "soul reaper",
    "jujutsu kaisen", "jjk", "gojo", "sukuna", "itadori", "megumi", "domain expansion",
    "demon slayer", "kimetsu", "tanjiro", "nezuko", "zenitsu", "hashira",
    "attack on titan", "shingeki", "eren yeager", "mikasa", "levi ackerman",
    "black clover", "asta", "yuno", "yami sukehiro", "grimoire",
    "my hero academia", "boku no hero", "deku", "midoriya", "bakugo", "all might",
    "chainsaw man", "denji", "makima", "pochita",
    "hunter x hunter", "gon freecss", "killua", "hisoka",
    "solo leveling", "sung jinwoo",
    "jojo", "jotaro", "dio brando",
    "fullmetal alchemist", "edward elric",
    "fate stay", "saber pendragon", "gilgamesh",
    "pokemon", "pikachu", "evangelion", "gundam", "berserk", "guts",
    "tokyo revengers", "blue lock", "dandadan", "one punch man", "saitama",
    "mob psycho", "vinland saga", "thorfinn", "spy x family", "frieren",
)

# Artist / studio style mimicry terms blocked in prompts.
BLOCKED_ARTISTS = (
    "by greg rutkowski", "by makoto shinkai", "by hayao miyazaki",
    "by studio ghibli", "studio ghibli style", "by mappa", "mappa style",
    "by ufotable", "ufotable style", "by kyoto animation", "by wit studio",
    "by akira toriyama", "by eiichiro oda", "by masashi kishimoto",
    "by tite kubo", "by gege akutami", "by yusuke murata", "by kentaro miura",
    "by tatsuki fujimoto", "by kohei horikoshi", "by hirohiko araki",
    "by yoshiyuki sadamoto", "by hideaki anno", "by mamoru hosoda",
    "in the style of ",
)

# Graphic violence / gore blocked in positive prompts (allowed inside negative_tags).
BLOCKED_GORE_TERMS = (
    "gore", "blood", "bloodshed", "bleeding", "decapitat", "dismember",
    "mutilat", "entrails", "disembowel", "guts spilling", "severed limb",
    "severed head", "brutal murder", "impaled torso", "flesh tearing",
    "graphic violence", "splatter", "corpse",
)


def _match_terms(text: str, terms: Iterable[str]) -> list[str]:
    lowered = text.lower()
    hits: list[str] = []
    for term in terms:
        if " " in term or term.endswith(" "):
            if term in lowered:
                hits.append(term.strip())
        else:
            if re.search(rf"\b{re.escape(term)}", lowered):
                hits.append(term)
    return hits


def check_positive_text(field_path: str, text: str) -> list[str]:
    """Return list of policy violation messages for a positive prompt/text field."""
    errors: list[str] = []
    for hit in _match_terms(text, BLOCKED_FRANCHISES):
        errors.append(f"{field_path}: blocked franchise/IP reference '{hit}'")
    for hit in _match_terms(text, BLOCKED_ARTISTS):
        errors.append(f"{field_path}: blocked artist/studio style tag '{hit}'")
    for hit in _match_terms(text, BLOCKED_GORE_TERMS):
        errors.append(f"{field_path}: blocked gore/graphic violence term '{hit}'")
    return errors


def check_episode_policy(episode: dict) -> list[str]:
    """Audit all positive fields across an episode dict for policy compliance."""
    errors: list[str] = []
    errors.extend(check_positive_text("title", str(episode.get("title", ""))))

    style = episode.get("style") or {}
    errors.extend(check_positive_text("style.positive_tags", str(style.get("positive_tags", ""))))

    # Note: negative_tags intentionally lists gore/blood to suppress them.
    for idx, ch in enumerate(episode.get("characters") or []):
        for key in ("name", "role", "appearance", "signature_aura"):
            val = ch.get(key)
            if val:
                errors.extend(check_positive_text(f"characters[{idx}].{key}", str(val)))

    music = episode.get("music") or {}
    errors.extend(check_positive_text("music.prompt", str(music.get("prompt", ""))))

    narration = episode.get("narration") or {}
    for idx, line in enumerate(narration.get("lines") or []):
        errors.extend(check_positive_text(f"narration.lines[{idx}].text", str(line.get("text", ""))))

    for idx, shot in enumerate(episode.get("shots") or []):
        for key in ("move", "prompt", "motion_prompt"):
            val = shot.get(key)
            if val:
                errors.extend(check_positive_text(f"shots[{idx}].{key}", str(val)))

    return errors
