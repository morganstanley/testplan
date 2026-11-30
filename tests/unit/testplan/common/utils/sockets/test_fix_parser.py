import pytest

from testplan.common.utils.sockets.fix.parser import FixParser, tagsoverride

ORDER = b"35=D\x0149=TW\x0156=ISLD\x0111=ID1\x0155=MSFT\x0154=1\x0138=100\x01"


def fix_msg(begin_string=b"FIX.4.2", body=ORDER, checksum=None):
    head = b"8=%s\x019=%d\x01" % (begin_string, len(body))
    return (
        head + body + (checksum or b"10=%03d\x01" % (sum(head + body) % 256))
    )


def parse(stream):
    """Feed the parser the way the FIX server and client read from a socket."""
    parser, pos, size = FixParser(), 0, 1
    while size:
        size, pos = parser.consume(stream[pos : pos + size]), pos + size
    return parser.buffer, stream[pos:]


@pytest.mark.parametrize("begin_string", [b"FIX.4.2", b"FIX.4.4", b"FIXT.1.1"])
def test_parse_message(begin_string):
    msg = fix_msg(begin_string)
    assert parse(msg) == (msg, b"")


def test_parse_stops_at_message_boundary():
    first, second = fix_msg(), fix_msg(body=b"35=0\x01")
    assert parse(first + second) == (first, second)


def test_parse_invalid_checksum_field():
    with pytest.raises(Exception, match="Incorrect checksum"):
        parse(fix_msg(checksum=b"99=000\x01"))


def test_tagsoverride():
    msg = {11: "ID1", 38: "100", 55: "MSFT"}
    assert tagsoverride(msg, {11: None, 38: "200", 44: "10.5"}) is msg
    assert msg == {38: "200", 44: "10.5", 55: "MSFT"}
