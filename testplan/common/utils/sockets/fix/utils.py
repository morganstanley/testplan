"""Utils for FIX."""

from testplan.common.utils.timing import utcnow

DATEFORMAT = "%Y%m%d-%H:%M:%S.%f"


def utc_timestamp():
    """
    :return: a UTCTimestamp (see FIX spec)
    :rtype: ``str``
    """
    return utcnow().strftime(DATEFORMAT)
