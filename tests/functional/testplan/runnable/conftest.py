"""HTTP fixtures for the running interactive server."""

# Keep this file outside the interactive package so its Flask skip runs
# during test collection, after pytest has loaded the initial fixtures.

import pytest
import requests


@pytest.fixture
def session():
    with requests.Session() as client:
        # Keep local tests independent of proxies and .netrc credentials.
        client.trust_env = False
        yield client
