"""Flask JSON provider shared by the report and interactive apps."""

import meteorjson

try:
    from flask.json.provider import JSONProvider
except ImportError as e:
    raise RuntimeError(
        "The Flask JSON provider requires Testplan's `interactive` extra."
    ) from e


class TestplanJSONProvider(JSONProvider):
    """Use MeteorJSON through its orjson compatibility package."""

    option = meteorjson.OPT_NAIVE_UTC

    def dumps(self, obj, *, option=None, default=None, **kwargs):
        return meteorjson.dumps(
            obj,
            option=self.option if option is None else option,
            default=str if default is None else default,
        ).decode()

    def loads(self, s, **kwargs):
        return meteorjson.loads(s)
