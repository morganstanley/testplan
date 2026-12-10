"""Interactive reload tests."""

import importlib
import io
import os
import shutil
import subprocess
import sys
import sysconfig
import tempfile
import time
from pathlib import Path
from unittest import mock

import pytest
from pytest_test_filters import skip_on_windows

from testplan import runnable
from testplan.runnable.interactive import base
from testplan.runnable.interactive.reloader import (
    ModuleReloader,
    _GraphModuleFinder,
)
from testplan.runners.local import LocalRunner
from testplan.testing.multitest import MultiTest

THIS_DIRECTORY = os.path.dirname(os.path.abspath(__file__))


@pytest.mark.parametrize(
    "script_content, module_deps",
    (
        ("import outer", {"__main__": ("outer",)}),
        (
            "import outer.mod",
            {
                "__main__": ("outer", "outer.mod"),
            },
        ),
        (
            "from outer import mod",
            {
                "__main__": ("outer", "outer.mod"),
            },
        ),
        (
            "import outer.mod.VAL",
            {
                "__main__": ("outer", "outer.mod"),
            },
        ),
        (
            "from outer.mod import VAL",
            {
                "__main__": ("outer", "outer.mod"),
            },
        ),
        (
            "import outer.middle",
            {
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer import middle",
            {
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.mod",
            {
                "__main__": ("outer", "outer.middle", "outer.middle.mod"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle import mod",
            {
                # "outer.middle" imports "mod" internally
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.mod.VAL",
            {
                "__main__": ("outer", "outer.middle", "outer.middle.mod"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle.mod import VAL",
            {
                "__main__": ("outer", "outer.middle", "outer.middle.mod"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.inner",
            {
                "__main__": ("outer", "outer.middle", "outer.middle.inner"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle import inner",
            {
                # "outer.middle" imports "inner" internally
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle import *",
            {
                # In "__main__": "import *" cannot build dependency
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.inner.mod1",
            {
                "__main__": (
                    "outer",
                    "outer.middle",
                    "outer.middle.inner",
                    "outer.middle.inner.mod1",
                ),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle.inner import mod1",
            {
                # "outer.middle.inner" imports "mod1" internally
                "__main__": ("outer", "outer.middle", "outer.middle.inner"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.inner.mod2",
            {
                "__main__": (
                    "outer",
                    "outer.middle",
                    "outer.middle.inner",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle.inner import mod2",
            {
                # "outer.middle.inner" imports "mod2" internally
                "__main__": ("outer", "outer.middle", "outer.middle.inner"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle.inner.mod2 import *",
            {
                "__main__": (
                    "outer",
                    "outer.middle",
                    "outer.middle.inner",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.extra",
            {
                "__main__": ("outer", "outer.middle", "outer.middle.extra"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "from outer.middle import extra",
            {
                # "outer.middle" imports "extra" internally
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        (
            "import outer.middle.extra import *",
            {
                # In "__main__": "import *" cannot build dependency
                "__main__": ("outer", "outer.middle"),
                "outer.middle": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.inner",
                    "outer.middle.mod",
                ),
                "outer.middle.inner": (
                    "outer",
                    "outer.middle",
                    "outer.middle.empty",
                    "outer.middle.inner.mod1",
                    "outer.middle.inner.mod2",
                ),
                "outer.middle.extra": (
                    "outer",
                    "outer.middle",
                    "outer.middle.extra",
                    "outer.middle.extra.mod1",
                    "outer.middle.extra.mod2",
                ),
            },
        ),
        # make sure loading namespace package won't raise exception
        (
            "import outer.namespace.mod1",
            {
                "__main__": ("outer",),
            },
        ),
    ),
)
def test_find_module(script_content, module_deps):
    """
    Check that `_GraphModuleFinder` utility can correctly build dependency
    graph between imported modules.

    We should verify that all import statements should be correctly traced
    and a dependency relationship between modules can be built. Consider
    these cases:
      -- import foo
      -- import foo.bar
      -- import foo.bar.VAL
      -- from foo import bar
      -- from foo.bar import VAL
      -- from foo.bar import *
      -- from . import bar     (inside foo)
      -- from .bar import VAL  (inside foo)
      -- from .bar import *    (inside foo)
      -- import foo.baz
      -- from .. import bar    (inside baz)

    So we design the various testcases to verify that we can correctly find
    dependency relationship among the packages and modules we are using.

    Some corner cases should be considered. In __init__.py file of a package,
    with or without imports in it, things can be different. A known example,
    when bar/__init__.py has "from . import qux" or "from .qux import sth",
    then `_GraphModuleFinder` gets difference result for 2 statements:
      -- import foo.bar.qux
      -- from foo.bar import qux

    Suppose you are importing "qux" in your "__main__" module, For the former,
    "__main__" directly depends on "foo", "foo.bar" and "foo.bar.qux", also,
    "foo.bar" depends on "foo.bar.qux", while for the latter, "__main__" only
    depends on "foo" and "foo.bar", it means "__main__" indirectly depends on
    "foo.bar.qux". Our `_GraphModuleFinder` is based on the standard library
    `modulefinder`, overrides its `import_hook` and `import_module` methods,
    refer to:
      -- https://github.com/python/cpython/blob/3.7/Lib/modulefinder.py#L214

    When importing "bar", the module "qux" will be loaded before "bar" is
    completely ready, thus "bar" should have an attribute called "qux", from
    the line above, we can know that when "__main__" loads "qux" from "bar",
    this piece of code is skipped and `import_module` method is not called,
    so, no direct dependency is built between "__main__" and "foo.bar.qux".
    Since that all direct/indirect dependencies will be recognized during
    reloading and our solution could work properly.

    An exception is that "from package import *" cannot always work. refer to:
      -- https://github.com/python/cpython/blob/3.7/Lib/modulefinder.py#L375

    All names represent * will be added into local namespace, however, no
    `import_module` is called and no direct dependency is built (although
    there might be indirect dependencies but that is not guaranteed). Just
    bear in mind that importing everything of a module is not encouraged
    in Python.
    """
    script_path = None
    try:
        with tempfile.NamedTemporaryFile("w", delete=False) as fp:
            fp.write(f"{script_content}\n")
            fp.flush()

        script_path = fp.name
        finder = _GraphModuleFinder(path=[THIS_DIRECTORY])

        try:
            finder.run_script(script_path)
        except OSError:
            raise RuntimeError(
                f"Could not run main module {script_path} as a script."
            )
        except Exception as err:
            print(err)
        else:
            if len(module_deps) > 0:
                assert len(finder._module_deps) == len(module_deps)
                for mod, deps in finder._module_deps.items():
                    assert module_deps[mod.__name__] == tuple(
                        sorted(dep.__name__ for dep in deps)
                    )
    finally:
        if script_path:
            os.remove(script_path)


def test_reload():
    """Tests reload functionality."""
    subprocess.check_call(
        [sys.executable, "interactive_executable.py"],
        cwd=os.path.dirname(os.path.abspath(__file__)),
    )


@pytest.fixture
def installed_libraries(tmp_path, monkeypatch):
    libraries = {key: tmp_path / "env" / key for key in ("purelib", "platlib")}
    for path in libraries.values():
        path.mkdir(parents=True)
    get_path = sysconfig.get_path

    def install_path(name, *args, **kwargs):
        if name in libraries:
            return str(libraries[name])
        return get_path(name, *args, **kwargs)

    monkeypatch.setattr(sysconfig, "get_path", install_path)
    monkeypatch.setattr(
        sys.modules["__main__"], "__file__", str(tmp_path / "plan.py")
    )
    monkeypatch.setattr(
        sys,
        "path",
        [*(str(p) for p in libraries.values()), str(tmp_path), *sys.path],
    )
    with mock.patch.dict(sys.modules):
        yield libraries


@pytest.mark.parametrize(
    "selection", ["package", "package_path", "module", "file_path"]
)
def test_reload_selected_installed_source(
    tmp_path, installed_libraries, selection
):
    vendor = installed_libraries["purelib"] / "reload_vendor"
    chosen = vendor / "chosen"
    chosen.mkdir(parents=True)
    (vendor / "__init__.py").write_text(
        "from .api import public_value as VALUE\n"
    )
    api = vendor / "api.py"
    api.write_text("from .chosen import VALUE as public_value\n")
    (vendor / "sibling.py").write_text(
        "import reload_unrelated_vendor\nVALUE = 1\n"
    )
    (vendor / "unused.py").touch()
    (installed_libraries["purelib"] / "reload_unrelated_vendor.py").touch()
    (chosen / "__init__.py").write_text(
        "from . import other\nfrom .driver import VALUE\n"
    )
    (chosen / "other.py").touch()
    driver = chosen / "driver.py"
    driver.write_text("VALUE = 1\n")
    (tmp_path / "plan.py").write_text("import reload_suite\n")
    (tmp_path / "reload_suite.py").write_text(
        "import reload_vendor.sibling\n"
        "from reload_vendor import VALUE\n"
        "from testplan.testing.multitest import testsuite, testcase\n"
        "@testsuite\n"
        "class Suite:\n"
        "    @testcase\n"
        "    def case(self, env, result): result.log(VALUE)\n"
    )
    suite = importlib.import_module("reload_suite").Suite()
    test = MultiTest(name="Reload", suites=[suite])
    result = mock.Mock()
    suite.case(None, result)
    result.log.assert_called_once_with(1)
    selected = {
        "package": sys.modules["reload_vendor.chosen"],
        "package_path": str(chosen),
        "module": sys.modules["reload_vendor.chosen.driver"],
        "file_path": str(driver),
    }[selection]

    with mock.patch("io.open_code", wraps=io.open_code) as open_code:
        watcher = ModuleReloader(extra_deps=[str(tmp_path), selected])
        (tmp_path / "reload_helper.py").write_text("VALUE = 42\n")
        driver.write_text("from reload_helper import VALUE\n")
        later = time.time() + 2
        os.utime(driver, (later, later))
        watcher.reload([test], rebuild_dependencies=True)

    suite.case(None, result)
    result.log.assert_called_with(42)
    assert "reload_helper" in {node.name for node in watcher._watched_modules}
    expected = {driver, api, vendor / "__init__.py", chosen / "__init__.py"}
    if selection.startswith("package"):
        expected.add(chosen / "other.py")
    library = installed_libraries["purelib"]
    watched = {
        Path(node.filepath).resolve() for node in watcher._watched_modules
    }
    assert {
        path for path in watched if path.is_relative_to(library)
    } == expected
    opened = {
        Path(call.args[0]).resolve() for call in open_code.call_args_list
    }
    # Reachable siblings may be inspected to find importers, but not watched.
    assert {
        path for path in opened if path.is_relative_to(library)
    } <= expected | {vendor / "sibling.py", chosen / "other.py"}


def test_find_installed_reexports_before_import(tmp_path, installed_libraries):
    pkg = installed_libraries["platlib"] / "reload_cold"
    pkg.mkdir()
    (pkg / "__init__.py").touch()
    (pkg / "api.py").write_text("from .bridge import VALUE\n")
    (pkg / "bridge.py").write_text("from .driver import VALUE\n")
    (pkg / "unrelated.py").write_text("VALUE = 1\n")
    driver = pkg / "driver.py"
    driver.write_text("VALUE = 1\n")
    (tmp_path / "plan.py").write_text(
        "import reload_cold.api\n"
        "from reload_cold.api import VALUE\n"
        "from reload_cold.unrelated import VALUE as OTHER\n"
    )

    watcher = ModuleReloader(extra_deps=[str(driver)])

    assert {node.name for node in watcher._watched_modules} == {
        "__main__",
        "reload_cold",
        "reload_cold.api",
        "reload_cold.bridge",
        "reload_cold.driver",
    }
    assert "reload_cold" not in sys.modules


@pytest.mark.parametrize(
    "statement", ["import reload_lib.api as api", "from reload_lib import api"]
)
def test_reload_driver_through_module_import(
    tmp_path, installed_libraries, statement
):
    pkg = installed_libraries["purelib"] / "reload_lib"
    pkg.mkdir()
    (pkg / "__init__.py").touch()
    (pkg / "api.py").write_text("from .driver import VALUE\n")
    driver = pkg / "driver.py"
    driver.write_text("VALUE = 1\n")
    (tmp_path / "plan.py").write_text("import reload_consumer\n")
    (tmp_path / "reload_consumer.py").write_text(
        f"{statement}\nVALUE = api.VALUE\n"
    )
    consumer = importlib.import_module("reload_consumer")
    assert consumer.VALUE == 1

    watcher = ModuleReloader(extra_deps=[str(driver)])
    driver.write_text("VALUE = 42\n")
    later = time.time() + 2
    os.utime(driver, (later, later))
    watcher.reload([], rebuild_dependencies=True)

    assert consumer.VALUE == 42


def test_unloaded_optional_source_does_not_block_reload(
    tmp_path, installed_libraries
):
    pkg = installed_libraries["purelib"] / "reload_optional"
    pkg.mkdir()
    (pkg / "__init__.py").write_text(
        "import sys\nif sys.version_info.major == 2:\n    from .legacy import VALUE\n"
    )
    (pkg / "legacy.py").write_text("print 'legacy'\nVALUE = 1\n")
    driver = pkg / "driver.py"
    driver.write_text("VALUE = 1\n")
    (tmp_path / "plan.py").write_text(
        "from reload_optional.driver import VALUE\n"
    )
    importlib.import_module("reload_optional.driver")

    watcher = ModuleReloader(extra_deps=[str(driver)])
    assert "reload_optional.legacy" not in {
        n.name for n in watcher._watched_modules
    }
    driver.write_text("VALUE =\n")
    with pytest.raises(SyntaxError) as exc:
        watcher.reload([], rebuild_dependencies=True)
    assert Path(exc.value.filename) == driver


def test_extra_file_does_not_expose_package_siblings(
    tmp_path, installed_libraries
):
    package = installed_libraries["purelib"] / "reload_driver_pkg"
    package.mkdir()
    (package / "__init__.py").touch()
    driver = package / "driver.py"
    driver.touch()
    (package / "reload_private_helper.py").touch()
    (tmp_path / "plan.py").write_text("import reload_driver_pkg.driver\n")

    watcher = ModuleReloader(extra_deps=[str(driver)])
    assert "reload_driver_pkg.driver" in {
        node.name for node in watcher._watched_modules
    }
    assert importlib.util.find_spec("reload_private_helper") is None


def test_reload_extra_file_after_temporary_import(
    tmp_path, installed_libraries, monkeypatch
):
    directory = tmp_path / "external"
    directory.mkdir()
    driver = directory / "reload_temp_driver.py"
    driver.write_text("VALUE = 1\n")
    (tmp_path / "plan.py").write_text("import reload_temp_driver\n")
    with monkeypatch.context() as temporary:
        temporary.syspath_prepend(str(directory))
        module = importlib.import_module("reload_temp_driver")

    watcher = ModuleReloader(extra_deps=[str(driver)])
    driver.write_text("VALUE = 42\n")
    later = time.time() + 2
    os.utime(driver, (later, later))
    watcher.reload([], rebuild_dependencies=True)

    assert module.VALUE == 42
    assert str(directory) not in sys.path


def test_finder_leaves_lazy_installed_module_unexecuted(
    tmp_path, installed_libraries
):
    name = "reload_lazy_vendor"
    (installed_libraries["purelib"] / f"{name}.py").write_text(
        "raise AssertionError('Reload executed a lazy import')\n"
    )
    spec = importlib.util.find_spec(name)
    spec.loader = importlib.util.LazyLoader(spec.loader)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    (tmp_path / "plan.py").write_text(f"import {name}\n")

    watcher = ModuleReloader()
    assert name not in {node.name for node in watcher._watched_modules}


def test_reload_local_symlink(tmp_path, installed_libraries, monkeypatch):
    app = tmp_path / "app"
    app.mkdir()
    helper = tmp_path / "shared.py"
    helper.write_text("VALUE = 1\n")
    try:
        (app / "reload_link.py").symlink_to(helper)
    except OSError as exc:
        pytest.skip(f"Cannot create symlinks: {exc}")
    plan = app / "plan.py"
    plan.write_text("import reload_link_suite\n")
    (app / "reload_link_suite.py").write_text(
        "from reload_link import VALUE\n"
    )
    monkeypatch.setattr(sys.modules["__main__"], "__file__", str(plan))
    monkeypatch.syspath_prepend(str(app))
    suite = importlib.import_module("reload_link_suite")

    watcher = ModuleReloader()
    helper.write_text("VALUE = 42\n")
    later = time.time() + 2
    os.utime(helper, (later, later))
    watcher.reload([], rebuild_dependencies=True)

    assert suite.VALUE == 42


def test_wide_watch_respects_import_order_and_symlinks(
    tmp_path, installed_libraries, monkeypatch
):
    library = installed_libraries["platlib"]
    installed = library / "shadowed.py"
    installed.touch()
    (tmp_path / "shadowed.py").touch()
    source = tmp_path / "editable_source.py"
    source.touch()
    alias = tmp_path / "alias"
    try:
        alias.symlink_to(library, target_is_directory=True)
        (library / "editable.py").symlink_to(source)
    except OSError as exc:
        pytest.skip(f"Cannot create symlinks: {exc}")
    monkeypatch.syspath_prepend(str(alias))
    (tmp_path / "plan.py").write_text("import shadowed\nimport editable\n")

    assert (
        Path(importlib.import_module("shadowed").__file__).resolve()
        == installed
    )
    with mock.patch("io.open_code", wraps=io.open_code) as open_code:
        watcher = ModuleReloader(extra_deps=[str(tmp_path)])

    assert {node.name for node in watcher._watched_modules} == {
        "__main__",
        "editable",
    }
    assert {
        Path(call.args[0]).resolve() for call in open_code.call_args_list
    } == {source}


@pytest.mark.parametrize("name", ["reload_job", "reload_jobs.suite"])
def test_reload_uses_scheduled_source(tmp_path, installed_libraries, name):
    tasks = tmp_path / "scheduled"
    relative = Path(*name.split(".")).with_suffix(".py")
    for root, value in [(installed_libraries["purelib"], -1), (tasks, 1)]:
        source = root / relative
        source.parent.mkdir(parents=True, exist_ok=True)
        if "." in name:
            (source.parent / "__init__.py").write_text(
                "from .suite import VALUE\n"
            )
        source.write_text(f"VALUE = {value}\n")
    (tmp_path / "plan.py").touch()
    watcher = ModuleReloader(scheduled_modules={name: str(tasks)})
    job = sys.modules[name]
    source = tasks / relative
    assert Path(job.__file__) == source
    assert job.VALUE == 1

    source.write_text("VALUE = 42\n")
    later = time.time() + 2
    os.utime(source, (later, later))
    watcher.reload([], rebuild_dependencies=True)

    assert job.VALUE == 42
    if "." in name:
        assert sys.modules["reload_jobs"].VALUE == 42


def get_case_paths(case_num):
    dir = Path(__file__).parent / "reload_cases"
    return dir / f"case_{case_num}_prev.py", dir / f"case_{case_num}_curr.py"


def import_case_assertions(case_num):
    mod = importlib.import_module(
        f"tests.functional.testplan.runnable.interactive.reload_cases.case_{case_num}_assertions"
    )
    return getattr(mod, "prev_assertions"), getattr(mod, "curr_assertions")


@skip_on_windows(reason="Reloader won't work with pytest on Windows.")
@pytest.mark.parametrize("case_num", tuple(range(3)))
def test_reload_testcase_change(case_num):
    prev_path, curr_path = get_case_paths(case_num)
    prev_assertions, curr_assertions = import_case_assertions(case_num)

    with mock.patch("cheroot.wsgi.Server"):
        f = tempfile.NamedTemporaryFile("r+", delete=False, suffix=".py")
        try:
            shutil.copy(prev_path, f.name)
            runner = runnable.TestRunner(name="TestRunner", interactive_port=0)
            runner.add_resource(LocalRunner())
            runner.schedule_all(
                path=Path(f.name).parent, name_pattern=Path(f.name).name
            )
            irunner = base.TestRunnerIHandler(runner)
            irunner.run_all_tests()

            prev_assertions(irunner.report)

            shutil.copy(curr_path, f.name)
            irunner.reload(rebuild_dependencies=True)
            irunner.reload_report()

            curr_assertions(irunner.report)
        finally:
            os.unlink(f.name)
