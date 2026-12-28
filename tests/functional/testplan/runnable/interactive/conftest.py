"""HTTP fixtures for the running interactive server."""

import pytest
import requests


@pytest.fixture
def session():
    with requests.Session() as client:
        # Keep local tests independent of proxies and .netrc credentials.
        client.trust_env = False
        yield client
