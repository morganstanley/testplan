"""
Module implementing RemoteService class. Based on RPyC package.
"""

import os
import re
import shlex
import shutil
import signal
import ssl
import subprocess
import tempfile
import warnings
from typing import Any, Collection, Dict, Optional

import rpyc
import rpyc.core.protocol
import rpyc.core.stream
import rpyc.utils.factory
from rpyc import Connection
from rpyc.core.service import ClassicClient
from schema import Or, Use

from testplan.common.config import ConfigOption
from testplan.common.entity import Resource, ResourceConfig
from testplan.common.remote import gen_cert
from testplan.common.remote.remote_resource import (
    RemoteResource,
    RemoteResourceConfig,
)
from testplan.common.utils.match import match_regexps_in_file
from testplan.common.utils.path import StdFiles
from testplan.common.utils.process import kill_process, subprocess_popen
from testplan.common.utils.remote import rm_cmd
from testplan.common.utils.timing import get_sleeper


class RemoteServiceConfig(ResourceConfig, RemoteResourceConfig):
    """
    Configuration object for
    :py:class:`~testplan.common.remote.remote_service.RemoteService` entity.
    """

    @classmethod
    def get_options(cls) -> Dict[Any, Any]:
        """Resource specific config options."""
        return {
            "name": str,
            # NOTE: currently we have ``get_remote_rpyc_bin`` in ``RuntimeBuilder``,
            # NOTE: do we still need this config option here?
            ConfigOption("rpyc_bin", default=None): str,
            ConfigOption("rpyc_port", default=0): int,
            ConfigOption("stop_timeout", default=5): Use(float),
            ConfigOption("safe_attrs", default=()): Or([str], (str,), {str}),
        }


class RemoteService(Resource, RemoteResource):
    """
    Spawns RPyC service on remote host via ssh and create RPyC connection for
    remote drivers. The connection uses mutual TLS with ephemeral self-signed
    certs made for each run.

    :param name: Name of the remote service.
    :param remote_host: Remote host name or IP address.
    :param rpyc_bin: Location of rpyc_classic.py script
    :param rpyc_port: Specific port for rpyc connection on the remote host. Defaults to 0
        which start the rpyc server on a random port.
    :param stop_timeout: Timeout of graceful shutdown (in seconds).
    :param safe_attrs: Extra attribute names that the remote host can read on
        any controller object it holds.

    Also inherits all
    :py:class:`~testplan.common.entity.base.Resource` and
    :py:class:`~testplan.common.remote.remote_resource.RemoteResource` options
    """

    CONFIG = RemoteServiceConfig

    def __init__(
        self,
        name: str,
        remote_host: str,
        rpyc_bin: Optional[str] = None,
        rpyc_port: int = 0,
        stop_timeout: float = 5,
        safe_attrs: Collection[str] = (),
        **options: Any,
    ) -> None:
        options.update(self.filter_locals(locals()))
        options["async_start"] = False
        # ``sigint_timeout`` is deprecated
        if "sigint_timeout" in options:
            options["stop_timeout"] = options.pop("sigint_timeout")
            warnings.warn(
                "``sigint_timeout`` argument is deprecated, "
                "please use ``stop_timeout`` instead.",
                DeprecationWarning,
            )
        super(RemoteService, self).__init__(**options)

        self.proc: Optional[subprocess.Popen[bytes]] = None
        # This mirrors the way default config is assigned, we only change
        # sync_request_timeout and pass it for the Connection object implicitly
        self.rpyc_config = rpyc.core.protocol.DEFAULT_CONFIG.copy()
        self.rpyc_config["sync_request_timeout"] = None
        # remote log matchers read local regex
        self.rpyc_config["safe_attrs"] = self.rpyc_config["safe_attrs"].union(
            {"pattern", "match"}, self.cfg.safe_attrs
        )
        # keep real classes of remote exceptions
        self.rpyc_config["instantiate_custom_exceptions"] = True
        self.rpyc_connection: Optional[Connection] = None
        self.rpyc_port: Optional[int] = None
        self.rpyc_pid: Optional[int] = None
        self.std: Optional[StdFiles] = None
        self._tls_local_dir: Optional[str] = None
        self._tls_remote_dir: Optional[str] = None

    def __repr__(self) -> str:
        """
        String representation.
        """
        return f"{self.__class__.__name__}[{self.cfg.name}]"

    def uid(self) -> str:
        """
        Unique identifier.
        """
        return str(self.cfg.name)

    def pre_start(self) -> None:
        """
        Before service start.
        """
        self.make_runpath_dirs()
        self.std = StdFiles(self.runpath)
        self._prepare_remote()

    def _setup_tls(self) -> None:
        """
        Make both cert pairs locally, copy the needed files over.
        We cannot generate certs on remote host as cryptography package may not be installed there.
        """
        local_dir = tempfile.mkdtemp(prefix="testplan_tls_")
        remote_dir = "/".join([self._remote_resource_runpath, "tls"])
        self._tls_local_dir = local_dir
        self._tls_remote_dir = remote_dir

        client_dir = os.path.join(local_dir, "client")
        server_dir = os.path.join(local_dir, "server")
        for role, directory in (
            ("client", client_dir),
            ("server", server_dir),
        ):
            certificate, private_key, _ = gen_cert.generate_identity(
                f"testplan-{role}", server=role == "server"
            )
            os.makedirs(directory, mode=0o700)
            key_path = os.path.join(directory, gen_cert.KEY_NAME)
            fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w", encoding="ascii") as stream:
                stream.write(private_key)
            with open(
                os.path.join(directory, gen_cert.CERT_NAME),
                "w",
                encoding="ascii",
            ) as stream:
                stream.write(certificate)

        self._ssh_client.exec_command(
            ["/bin/mkdir", "-p", "-m", "700", remote_dir],
            label="create remote tls dir",
        )
        key, cert = gen_cert.KEY_NAME, gen_cert.CERT_NAME
        for local_path, name in (
            (os.path.join(server_dir, key), "server_key.pem"),
            (os.path.join(server_dir, cert), "server.pem"),
            (os.path.join(client_dir, cert), "client.pem"),
        ):
            self._transfer_data(
                source=local_path,
                target=f"{remote_dir}/{name}",
                remote_target=True,
            )

    def _discard_tls(self) -> None:
        """
        Delete all key and cert files, local and remote.
        """
        if self._tls_local_dir:
            shutil.rmtree(self._tls_local_dir, ignore_errors=True)
            self._tls_local_dir = None
        if self._tls_remote_dir:
            try:
                rc, _, err = self._ssh_client.exec_command(
                    rm_cmd(self._tls_remote_dir),
                    label="delete remote tls dir",
                    check=False,
                )
            except Exception as exc:
                rc, err = -1, str(exc)
            if rc:
                self.logger.warning(
                    "%s: cannot delete remote tls dir %s: %s",
                    self,
                    self._tls_remote_dir,
                    err,
                )
            else:
                self._tls_remote_dir = None

    def _connect_tls(self) -> Connection:
        """
        Connect to the server, both sides check the peer cert.
        """
        assert self._tls_local_dir is not None
        assert self.rpyc_port is not None

        server_dir = os.path.join(self._tls_local_dir, "server")
        client_dir = os.path.join(self._tls_local_dir, "client")
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        # trust only the pinned server cert, no hostname in it
        context.check_hostname = False
        context.verify_mode = ssl.CERT_REQUIRED
        context.load_verify_locations(
            cafile=os.path.join(server_dir, gen_cert.CERT_NAME)
        )
        context.load_cert_chain(
            certfile=os.path.join(client_dir, gen_cert.CERT_NAME),
            keyfile=os.path.join(client_dir, gen_cert.KEY_NAME),
        )

        plain = rpyc.core.stream.SocketStream.connect(
            self.cfg.remote_host, self.rpyc_port, keepalive=True
        )
        try:
            tls_sock = context.wrap_socket(plain.sock)
        except BaseException:
            plain.close()
            raise
        tls_sock.settimeout(None)
        stream = rpyc.core.stream.SocketStream(tls_sock)

        return rpyc.utils.factory.connect_stream(
            stream,
            # expose nothing to the remote peer
            service=ClassicClient,
            config=self.rpyc_config,
        )

    def starting(self) -> None:
        """
        Starting the rpyc service on remote host.
        """
        rpyc_bin = (
            self.cfg.rpyc_bin
            or self._remote_runtime_builder.get_remote_rpyc_bin()
        )
        self._setup_tls()
        remote_dir = self._tls_remote_dir

        # TODO: refactor, use self._ssh_client instead
        # TODO: make use of paramiko Channel, add apis to our wrapper class
        cmd = self.cfg.ssh_cmd(
            self.ssh_cfg,
            shlex.join(
                [
                    self.remote_python_bin,
                    "-uB",
                    rpyc_bin,
                    "--host",
                    "0.0.0.0",
                    "-p",
                    str(self.cfg.rpyc_port),
                    "--ssl-keyfile",
                    f"{remote_dir}/server_key.pem",
                    "--ssl-certfile",
                    f"{remote_dir}/server.pem",
                    "--ssl-cafile",
                    f"{remote_dir}/client.pem",
                ]
            ),
        )

        self.proc = subprocess_popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=self.std.out,  # type: ignore[arg-type, union-attr]
            stderr=self.std.err,  # type: ignore[arg-type, union-attr]
            cwd=self.runpath,
        )

        self.logger.debug(
            "%s executes cmd: %s\n"
            "\tRunpath: %s\n"
            "\tPID: %s\n"
            "\tOut file: %s\n"
            "\tErr file: %s",
            self,
            " ".join(cmd),
            self.runpath,
            self.proc.pid,
            self.std.out_path,  # type: ignore[union-attr]
            self.std.err_path,  # type: ignore[union-attr]
        )

    def _wait_started(self, timeout: Optional[float] = None) -> None:
        """
        Waits for RPyC server start, changes status to STARTED.

        :param timeout: timeout in seconds
        :raises RuntimeError: if server startup fails
        """
        effective_timeout: float = (
            timeout if timeout is not None else self.cfg.status_wait_timeout
        )
        sleeper = get_sleeper(
            interval=0.2,
            timeout=effective_timeout,
            raise_timeout_with_msg=f"RPyC server start timeout, logfile = {self.std.err_path}",  # type: ignore[union-attr]
        )
        while next(sleeper):
            done, extracts, _ = match_regexps_in_file(
                self.std.err_path,  # type: ignore[union-attr]
                [re.compile(".*server started on .*:(?P<port>.*)")],
            )

            if done:
                self.rpyc_port = int(extracts["port"])
                self.logger.info(
                    "Remote RPyc server started on %s:%s",
                    self.cfg.remote_host,
                    self.rpyc_port,
                )
                super(RemoteService, self)._wait_started(timeout=timeout)
                return

            if self.proc and self.proc.poll() is not None:
                raise RuntimeError(
                    f"{self} process exited: {self.proc.returncode} (logfile = {self.std.err_path})"  # type: ignore[union-attr]
                )

    def post_start(self) -> None:
        """
        After service is started.
        """
        self._config_server()

    def _config_server(self) -> None:
        """
        Configures rpyc connection.
        """
        try:
            self.rpyc_connection = self._connect_tls()
        finally:
            # server has read the files by now
            self._discard_tls()

        self.rpyc_pid = self.rpyc_connection.modules.os.getpid()

        for path in self._remote_sys_path():
            self.rpyc_connection.modules.sys.path.append(path)

        self.rpyc_connection.modules.os.chdir(self._working_dirs.remote)
        self.rpyc_connection.modules.os.environ["PWD"] = (
            self._working_dirs.remote
        )

        if "" not in self.rpyc_connection.modules.sys.path:
            self.rpyc_connection.modules.sys.path.insert(0, "")

    def pre_stop(self) -> None:
        """
        Before stopping the service.
        """
        self._discard_tls()
        self._fetch_results()

    def post_stop(self) -> None:
        """
        After stopping the service.
        """
        self._clean_remote()

    def stopping(self) -> None:
        """
        Stops remote rpyc process.
        """
        try:
            if self.rpyc_connection is None:
                raise RuntimeError("rpyc connection is not established")
            self.rpyc_connection.modules.os.kill(self.rpyc_pid, signal.SIGTERM)
        except EOFError:
            pass
        finally:
            # if remote rpyc server is shutdown successfully, ssh proc is also finished
            # otherwise we need to manual kill this orphaned ssh procc
            if self.proc:
                kill_process(self.proc, self.cfg.stop_timeout)
