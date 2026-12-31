Replaced deprecated ``datetime.utcnow()`` with a timezone-aware UTC time in FIX message timestamps (``SendingTime``) and diff headers, removing ``DeprecationWarning`` on Python 3.12+.
