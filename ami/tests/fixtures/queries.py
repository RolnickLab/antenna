"""Test helpers for query-count assertions.

``no_query_cache()`` lives in ``ami/utils/query_cache.py`` because production code uses it too.
It is re-exported here so that existing test imports keep working.
"""

from ami.utils.query_cache import no_query_cache

__all__ = ["no_query_cache"]
