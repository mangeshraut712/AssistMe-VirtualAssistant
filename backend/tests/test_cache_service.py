"""Exercise the in-memory cache with no external services."""

from importlib import import_module
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from app.services.cache_service import CacheService


@pytest.fixture(autouse=True)
def isolated_cache(monkeypatch):
    """Keep cache operations local regardless of developer settings."""
    monkeypatch.delenv("REDIS_URL", raising=False)
    monkeypatch.setenv("CACHE_ENABLED", "true")
    monkeypatch.delenv("CACHE_MAX_MEMORY_ENTRIES", raising=False)


@pytest.mark.anyio
async def test_cache_service_set_and_get():
    cache = CacheService()
    await cache.clear()

    ok = await cache.set("test_key", {"msg": "hello", "count": 42})
    assert ok is True

    val = await cache.get("test_key")
    assert val == {"msg": "hello", "count": 42}
    assert await cache.has("test_key") is True


@pytest.mark.anyio
async def test_cache_service_ttl_expiration(monkeypatch):
    """Advance a cache-local clock without sleeping."""
    clock = SimpleNamespace(time=lambda: 100)
    monkeypatch.setattr(import_module("app.services.cache_service"), "time", clock)
    cache = CacheService()
    await cache.clear()

    await cache.set("expiring_key", "active", ttl=1)
    assert await cache.get("expiring_key") == "active"
    assert await cache.has("expiring_key") is True

    clock.time = lambda: 102
    assert await cache.get("expiring_key") is None
    assert await cache.has("expiring_key") is False


@pytest.mark.anyio
async def test_cache_service_delete_and_clear():
    cache = CacheService()
    await cache.clear()

    await cache.set("k1", "v1")
    await cache.set("k2", "v2")

    assert await cache.has("k1") is True
    assert await cache.has("k2") is True

    deleted = await cache.delete("k1")
    assert deleted is True
    assert await cache.has("k1") is False
    assert await cache.has("k2") is True

    cleared = await cache.clear()
    assert cleared is True
    assert await cache.has("k2") is False


@pytest.mark.anyio
async def test_cache_service_capacity_eviction(monkeypatch):
    monkeypatch.setenv("CACHE_MAX_MEMORY_ENTRIES", "3")
    cache = CacheService()
    await cache.clear()

    await cache.set("a", 1)
    await cache.set("b", 2)
    await cache.set("c", 3)


    # Adding a 4th element should evict the oldest entry "a"
    await cache.set("d", 4)
    assert await cache.get("a") is None
    assert await cache.get("b") == 2
    assert await cache.get("c") == 3
    assert await cache.get("d") == 4


@pytest.mark.anyio
async def test_cache_service_overwrite_at_capacity_keeps_other_entries(monkeypatch):
    """Updating a key in a full cache must not evict a different key."""
    monkeypatch.setenv("CACHE_MAX_MEMORY_ENTRIES", "2")
    cache = CacheService()
    await cache.clear()

    await cache.set("a", 1)
    await cache.set("b", 2)
    await cache.set("b", 3)

    assert await cache.get("a") == 1
    assert await cache.get("b") == 3


@pytest.mark.anyio
async def test_cache_service_disabled(monkeypatch):
    monkeypatch.setenv("CACHE_ENABLED", "false")
    cache = CacheService()
    assert cache.enabled is False

    assert await cache.set("disabled_key", "val") is False
    assert await cache.get("disabled_key") is None
    assert await cache.has("disabled_key") is False


@pytest.mark.anyio
@pytest.mark.parametrize("capacity", ["invalid", "0", "-1"])
async def test_cache_with_invalid_capacity(monkeypatch, capacity):
    """Bad capacity settings should fall back to a usable cache."""
    monkeypatch.setenv("CACHE_MAX_MEMORY_ENTRIES", capacity)
    cache = CacheService()
    assert await cache.set("key", None)
    assert await cache.has("key")
    await cache.delete("key")
    assert not await cache.has("key")


@pytest.mark.anyio
async def test_cache_can_distinguish_null_and_missing():
    """Presence does not depend on the value stored."""
    cache = CacheService()
    assert await cache.set("null", None)
    assert await cache.has("null")
    assert not await cache.has("missing")


@pytest.mark.anyio
async def test_redis_presence_uses_exists():
    """Check presence without fetching or decoding a value."""
    cache = CacheService()
    cache.redis = SimpleNamespace(exists=AsyncMock(side_effect=[1, 0, OSError("offline")]))
    assert await cache.has("null")
    assert not await cache.has("missing")
    assert not await cache.has("unavailable")


@pytest.mark.anyio
async def test_cache_lookup_does_not_hide_programming_errors():
    """Unexpected implementation errors are distinct from connectivity failures."""
    cache = CacheService()
    cache.redis = SimpleNamespace(exists=AsyncMock(side_effect=TypeError("bad invocation")))
    with pytest.raises(TypeError, match="bad invocation"):
        await cache.has("key")
