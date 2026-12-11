"""
Limits on guessing. Counts live in the shared cache (Redis on the servers),
so the limit holds across every app server.
"""

import hashlib

from django.core.cache import cache

WINDOW_SECONDS = 15 * 60
MAX_PER_ACCOUNT = 8   # wrong passwords for one email in 15 minutes
MAX_PER_IP = 40       # wrong passwords from one address in 15 minutes (a school shares one IP)


def _key(kind: str, value: str) -> str:
    return f"limit:{kind}:" + hashlib.sha256(value.lower().encode()).hexdigest()[:32]


def blocked(email: str, ip: str | None) -> bool:
    return (cache.get(_key("email", email), 0) >= MAX_PER_ACCOUNT
            or (ip is not None and cache.get(_key("ip", ip), 0) >= MAX_PER_IP))


def failed(email: str, ip: str | None) -> None:
    for key in (_key("email", email), _key("ip", ip) if ip else None):
        if key is None:
            continue
        cache.add(key, 0, WINDOW_SECONDS)
        try:
            cache.incr(key)
        except ValueError:  # expired between add and incr
            cache.set(key, 1, WINDOW_SECONDS)


def clear(email: str) -> None:
    cache.delete(_key("email", email))


def hit(kind: str, value: str, limit: int, window: int = WINDOW_SECONDS) -> bool:
    """Count one use; True once the limit is passed (e.g. reset emails)."""
    key = _key(kind, value)
    cache.add(key, 0, window)
    try:
        return cache.incr(key) > limit
    except ValueError:
        cache.set(key, 1, window)
        return False
