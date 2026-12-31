import datetime

import pytest

from testplan.common.utils.sockets.fix.utils import DATEFORMAT, utc_timestamp


@pytest.mark.filterwarnings("error::DeprecationWarning")
def test_utc_timestamp():
    ts = datetime.datetime.strptime(utc_timestamp(), DATEFORMAT)
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    assert abs(now - ts) < datetime.timedelta(seconds=5)
