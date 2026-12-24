"""
Cache Service for AssistMe
Provides Redis-based caching with in-memory fallback
"""

import json
import logging
import os
import time
from typing import Any, Optional

_LOOKUP_ERRORS: tuple[type[Exception], ...]
try:
    from redis.exceptions import RedisError
except ImportError:
    _LOOKUP_ERRORS = (OSError,)
else:
    _LOOKUP_ERRORS = (OSError, RedisError)

logger = logging.getLogger(__name__)


class CacheService:
    def __init__(self):
        self.redis_url = os.getenv("REDIS_URL")
        self.redis = None
        self._memory_cache: dict[str, tuple[Any, Optional[float]]] = {}
        try:
            capacity = int(os.getenv("CACHE_MAX_MEMORY_ENTRIES", "1000"))
        except ValueError:
            capacity = 1000
        self._max_memory_entries = capacity if capacity > 0 else 1000

        cache_env = os.getenv("CACHE_ENABLED", "true").lower()
        self.enabled = cache_env in ("1", "true", "yes")

        if self.redis_url:
            try:
                import redis.asyncio as redis

                self.redis = redis.from_url(self.redis_url, decode_responses=True)
                logger.info("Redis cache initialized")
            except ImportError:
                logger.warning("redis-py not installed, using in-memory cache")
            except Exception as e:
                logger.warning(f"Failed to connect to Redis: {e}")

    async def get(self, key: str) -> Optional[Any]:
        """Get value from cache"""
        if not self.enabled:
            return None
        try:
            if self.redis:
                value = await self.redis.get(key)
                if value:
                    return json.loads(value)
            entry = self._memory_entry(key)
            return entry[0] if entry is not None else None
        except Exception as e:
            logger.warning(f"Cache get error: {e}")
            return None

    async def set(self, key: str, value: Any, ttl: int = 3600) -> bool:
        """Set value in cache with TTL (seconds)"""
        if not self.enabled:
            return False
        try:
            if self.redis:
                serialized = json.dumps(value)
                await self.redis.set(key, serialized, ex=ttl)
            else:
                now = time.time()
                is_new_key = key not in self._memory_cache
                if is_new_key and len(self._memory_cache) >= self._max_memory_entries:
                    self._prune_expired(now)
                    if len(self._memory_cache) >= self._max_memory_entries:
                        first_key = next(iter(self._memory_cache))
                        self._memory_cache.pop(first_key, None)
                expire_at = (now + ttl) if ttl and ttl > 0 else None
                self._memory_cache[key] = (value, expire_at)
            return True
        except Exception as e:
            logger.warning(f"Cache set error: {e}")
            return False

    def _prune_expired(self, now: Optional[float] = None) -> int:
        """Remove expired items from in-memory cache"""
        if now is None:
            now = time.time()
        expired = [k for k, (_, exp) in self._memory_cache.items() if exp is not None and now > exp]
        for k in expired:
            self._memory_cache.pop(k, None)
        return len(expired)

    async def delete(self, key: str) -> bool:
        """Delete value from cache"""
        try:
            if self.redis:
                await self.redis.delete(key)
            self._memory_cache.pop(key, None)
            return True
        except Exception as e:
            logger.warning(f"Cache delete error: {e}")
            return False

    async def clear(self) -> bool:
        """Clear all cache"""
        try:
            if self.redis:
                await self.redis.flushdb()
            self._memory_cache.clear()
            return True
        except Exception as e:
            logger.warning(f"Cache clear error: {e}")
            return False

    def _memory_entry(self, key: str) -> Optional[tuple[Any, Optional[float]]]:
        """Return the live entry, preserving the distinction between null and absent."""
        entry = self._memory_cache.get(key)
        if entry is not None and entry[1] is not None and time.time() > entry[1]:
            self._memory_cache.pop(key, None)
            return None
        return entry

    async def has(self, key: str) -> bool:
        """Check if key exists and is unexpired."""
        if not self.enabled:
            return False
        if self.redis:
            try:
                return bool(await self.redis.exists(key))
            except _LOOKUP_ERRORS as exc:
                logger.warning("Cache existence check failed: %s", exc)
                return False
        return self._memory_entry(key) is not None


# Global instance
cache_service = CacheService()
