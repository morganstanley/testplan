"""Flask JSON provider shared by the report and interactive apps."""

import orjson
from flask.json.provider import JSONProvider


class TestplanJSONProvider(JSONProvider):
    """Use MeteorJSON through its orjson compatibility package."""

    option = orjson.OPT_NAIVE_UTC

    def dumps(self, obj, *, option=None, default=None, **kwargs):
        return orjson.dumps(
            obj,
            option=self.option if option is None else option,
            default=str if default is None else default,
        ).decode()

    def loads(self, s, **kwargs):
        return orjson.loads(s)
