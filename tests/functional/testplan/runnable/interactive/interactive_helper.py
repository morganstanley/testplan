import requests

from testplan.common.utils.timing import wait


class InteractiveSession(requests.Session):
    """Authenticated client for one running plan's interactive API."""

    def __init__(self, plan):
        super().__init__()
        host, port = plan.interactive.http_handler_info
        assert host == "127.0.0.1"
        self.base_url = f"http://{host}:{port}/api/v1/interactive"
        # Ignore proxies and .netrc credentials for this local test server.
        self.trust_env = False
        token = plan.interactive.auth_token
        self.headers["Authorization"] = f"Bearer {token}"

    def request(self, method, url, **kwargs):
        return super().request(method, self.base_url + url, **kwargs)


def interactive_started(plan):
    return plan.interactive.http_handler_info[0] is not None


def wait_for_interactive_start(plan):
    wait(
        lambda: interactive_started(plan),
        5,
        raise_on_timeout=True,
    )
