from testplan.common.utils.timing import wait


def authenticate(session, plan):
    """Configure bearer authentication and return the plan's API URL."""
    host, port = plan.interactive.http_handler_info
    assert host == "127.0.0.1"
    session.headers["Authorization"] = f"Bearer {plan.interactive.auth_token}"
    return f"http://{host}:{port}/api/v1/interactive"


def interactive_started(plan):
    return plan.interactive.http_handler_info[0] is not None


def wait_for_interactive_start(plan):
    wait(
        lambda: interactive_started(plan),
        5,
        raise_on_timeout=True,
    )
