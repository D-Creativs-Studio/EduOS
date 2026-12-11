"""
School IDs, the same scheme as the frontend (frontend/src/lib/school-id.ts).

A School ID looks like EDU-7K3Q9P: five random characters and a check
character, from an alphabet without 0/O and 1/I/L so it can be read out over
the phone. Staff and student numbers carry the same six-character code,
e.g. 7K3Q9P-STF-035, so a number on its own says which school it belongs to.
"""

import re
import secrets

ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
_PATTERN = re.compile(r"^EDU-([2-9A-HJKMNP-Z]{5})([2-9A-HJKMNP-Z])$")


def check_char(body: str) -> str:
    total = sum(ALPHABET.index(ch) * (i + 2) for i, ch in enumerate(body))
    return ALPHABET[total % len(ALPHABET)]


def make_school_id() -> str:
    body = "".join(secrets.choice(ALPHABET) for _ in range(5))
    return f"EDU-{body}{check_char(body)}"


def is_school_id(value: object) -> bool:
    if not isinstance(value, str):
        return False
    match = _PATTERN.match(value)
    return bool(match and check_char(match.group(1)) == match.group(2))


def school_code(school_id: str) -> str:
    """EDU-7K3Q9P -> 7K3Q9P"""
    return school_id.removeprefix("EDU-")
