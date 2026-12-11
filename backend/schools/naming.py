"""
A school's web address (academia.eduos.com) and its ID code (AES).

The subdomain is how people reach the school; it can be changed later. The
ID code starts every staff, student and parent ID (AES-STF-002), so it is
fixed once the first ID has been given out: those IDs are printed on cards
and report sheets.
"""

import re

from django.utils.text import slugify

SUBDOMAIN_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$")  # 3-30 characters
ID_CODE_RE = re.compile(r"^[A-Z][A-Z0-9]{1,4}$")  # 2-5 characters, starts with a letter

# Addresses EduOS keeps for itself.
RESERVED_SUBDOMAINS = frozenset(
    """www api app admin board auth login signin signup account accounts dashboard
    mail email smtp ftp static assets cdn media files img images help support docs
    status blog news about pricing billing pay payments paystack webhooks staging
    dev test demo sandbox preview beta eduos school schools portal secure""".split()
)

# Codes that would read badly or clash with ID parts.
RESERVED_ID_CODES = frozenset({"EDU", "STF", "STU", "PAR", "ADM", "SYS", "TEST", "NULL"})

_SKIP_WORDS = {"the", "of", "and", "&", "for", "at", "in", "ltd", "limited"}


def subdomain_problem(value: str) -> str | None:
    """Why a subdomain can't be used, or None if it can."""
    if not SUBDOMAIN_RE.match(value or ""):
        return "Use 3 to 30 lowercase letters, numbers or hyphens, not starting or ending with a hyphen."
    if "--" in value:
        return "Don't use two hyphens in a row."
    if value in RESERVED_SUBDOMAINS:
        return "That address is reserved. Please choose another."
    return None


def id_code_problem(value: str) -> str | None:
    if not ID_CODE_RE.match(value or ""):
        return "Use 2 to 5 capital letters or numbers, starting with a letter, e.g. AES."
    if value in RESERVED_ID_CODES:
        return "That code is reserved. Please choose another."
    return None


def suggest_subdomain(name: str) -> str:
    """'Academia Elite School' -> 'academia-elite-school', trimmed to fit."""
    base = slugify(name)[:30].strip("-") or "school"
    return base if len(base) >= 3 else f"{base}-school"


def suggest_id_code(name: str) -> str:
    """Initials of the name: 'Academia Elite School' -> 'AES'."""
    words = [w for w in re.split(r"[^A-Za-z0-9]+", name) if w and w.lower() not in _SKIP_WORDS]
    initials = "".join(w[0] for w in words).upper()[:4]
    if len(initials) < 2:
        letters = re.sub(r"[^A-Za-z]", "", name).upper()
        initials = (letters[:3] or "SCH")
    if not initials[0].isalpha():
        initials = "S" + initials[:3]
    return initials


def first_free(candidate: str, taken, limit: int, joiner: str = "") -> str:
    """candidate, or candidate2, candidate3 ... (kept within limit characters)."""
    if not taken(candidate):
        return candidate
    n = 2
    while True:
        tail = f"{joiner}{n}"
        option = candidate[: limit - len(tail)].rstrip("-") + tail
        if not taken(option):
            return option
        n += 1
