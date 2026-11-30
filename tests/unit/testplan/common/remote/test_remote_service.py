import os
import ssl
import stat
import sys
import threading
from pathlib import Path
from unittest import mock

import pytest
from rpyc import SlaveService
from rpyc.utils.authenticators import SSLAuthenticator
from rpyc.utils.server import ThreadedServer

from testplan.common.remote import gen_cert
from testplan.common.remote.remote_service import RemoteService


@pytest.fixture
def service():
    svc = RemoteService("tls", "127.0.0.1")
    svc._remote_resource_runpath = "/remote/run"
    svc._ssh_client = mock.MagicMock()
    svc._ssh_client.exec_command.return_value = (0, "", "")
    svc._transfer_data = mock.MagicMock(return_value=(0, None, None))
    svc.proc = None
    svc.rpyc_connection = None
    return svc


def _remote_dir_deleted(svc, remote_dir):
    calls = svc._ssh_client.exec_command.call_args_list
    return any(
        c.kwargs.get("label") == "delete remote tls dir"
        and remote_dir in c.args[0]
        for c in calls
    )


def _write_identity(directory, server):
    certificate, key, _ = gen_cert.generate_identity(
        directory.name, server=server
    )
    directory.mkdir(exist_ok=True)
    (directory / gen_cert.CERT_NAME).write_text(certificate)
    (directory / gen_cert.KEY_NAME).write_text(key)


@pytest.mark.parametrize(
    "case",
    [
        "trusted",
        "client_role",
        "server_role",
        "foreign_client",
        "foreign_server",
    ],
)
def test_rpyc_tls_peer_authentication(service, tmp_path, case, monkeypatch):
    service._setup_tls()
    local_dir = Path(service._tls_local_dir)
    remote_dir = service._tls_remote_dir
    client_dir, server_dir = local_dir / "client", local_dir / "server"
    # Windows stat modes do not represent POSIX access permissions.
    if os.name == "posix":
        for directory in (client_dir, server_dir):
            assert stat.S_IMODE(directory.stat().st_mode) == 0o700
            assert (
                stat.S_IMODE((directory / gen_cert.KEY_NAME).stat().st_mode)
                == 0o600
            )
    peer_client_dir, peer_server_dir = client_dir, server_dir
    if case == "client_role":
        _write_identity(client_dir, server=True)
    elif case == "server_role":
        _write_identity(server_dir, server=False)
    elif case == "foreign_client":
        peer_client_dir = tmp_path / "foreign-client"
        _write_identity(peer_client_dir, server=False)
    elif case == "foreign_server":
        peer_server_dir = tmp_path / "foreign-server"
        _write_identity(peer_server_dir, server=True)

    server = ThreadedServer(
        SlaveService,
        hostname="127.0.0.1",
        port=0,
        auto_register=False,
        authenticator=SSLAuthenticator(
            keyfile=str(peer_server_dir / gen_cert.KEY_NAME),
            certfile=str(peer_server_dir / gen_cert.CERT_NAME),
            ca_certs=str(peer_client_dir / gen_cert.CERT_NAME),
            cert_reqs=ssl.CERT_REQUIRED,
        ),
    )
    thread = threading.Thread(target=server.start, daemon=True)
    thread.start()
    service.rpyc_port = server.port
    # The RPyC server shares this process: keep its working directory unchanged
    # and restore the environment/path updates made by post_start().
    service._working_dirs.remote = os.getcwd()
    monkeypatch.setattr(service, "_remote_sys_path", lambda: [])
    monkeypatch.setattr(sys, "path", list(sys.path))
    monkeypatch.setenv("PWD", os.getcwd())
    try:
        if case == "trusted":
            service.post_start()
            assert service.rpyc_connection.modules.builtins.sum([2, 5]) == 7
        else:
            with pytest.raises((ssl.SSLError, EOFError, ConnectionError)):
                service.post_start()
        assert not local_dir.exists()
        assert _remote_dir_deleted(service, remote_dir)
    finally:
        if service.rpyc_connection is not None:
            service.rpyc_connection.close()
        server.close()
        thread.join(timeout=5)
        service._discard_tls()
        assert not thread.is_alive()


def test_certs_deleted_if_fetch_fails(service):
    service._setup_tls()
    local_dir, remote_dir = service._tls_local_dir, service._tls_remote_dir

    with mock.patch.object(
        service, "_fetch_results", side_effect=OSError("fetch failed")
    ):
        with pytest.raises(OSError):
            service.pre_stop()

    assert not os.path.exists(local_dir)
    assert _remote_dir_deleted(service, remote_dir)
