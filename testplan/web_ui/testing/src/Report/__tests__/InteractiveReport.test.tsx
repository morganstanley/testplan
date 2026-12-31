/* Tests the InteractiveReport component. */
import React, { createRef, type RefObject } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, useLocation } from "react-router-dom";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import base64url from "base64url";
import { getDefaultStore } from "jotai";

import { InteractiveReportComponent } from "../InteractiveReport";
import { pendingEnvRequestAtom } from "../../Common/context";
import type {
  ReportItem,
  TestGroupEntry,
  TestplanReport,
} from "../../Common/types";
import type { SearchTerm } from "../../Parser/SearchFieldParser";
import { isReportLeaf } from "../reportUtils";
import { visibleText } from "../../Common/testUtils";
import { useTreeViewPreference } from "../../UserSettings/UserSettings";

const complete = (report: unknown) => {
  let hash = 0;
  const visit = (entry: ReportItem) => {
    entry.hash = ++hash;
    entry.counter = { passed: 0, failed: 0, error: 0, total: 0 };
    if (!isReportLeaf(entry)) {
      entry.entries.forEach(visit);
    }
  };
  visit(report as TestplanReport);
  return report as TestplanReport;
};

const initialReport = () =>
  complete({
    category: "testplan",
    uid: "TestplanUID",
    timer: {},
    status: "unknown",
    runtime_status: "ready",
    env_status: null,
    meta: {},
    status_override: null,
    attachments: {},
    tags_index: {},
    name: "TestplanName",
    parent_uids: [],
    type: "TestGroupReport",
    hash: 12345,
    entries: [
      {
        category: "multitest",
        uid: "MultiTestUID",
        timer: {},
        description: null,
        tags: {},
        status: "unknown",
        runtime_status: "ready",
        env_status: "STOPPED",
        part: null,
        status_override: null,
        name: "MultiTestName",
        fix_spec_path: null,
        parent_uids: ["TestplanUID"],
        type: "TestGroupReport",
        hash: 12345,
        entries: [
          {
            category: "testsuite",
            uid: "SuiteUID",
            timer: {},
            description: null,
            tags: {},
            status: "unknown",
            runtime_status: "ready",
            env_status: null,
            part: null,
            status_override: null,
            name: "SuiteName",
            fix_spec_path: null,
            parent_uids: ["TestplanUID", "MultiTestUID"],
            type: "TestGroupReport",
            hash: 12345,
            entries: [
              {
                type: "TestCaseReport",
                parent_uids: ["TestplanUID", "MultiTestUID", "SuiteUID"],
                logs: [],
                entries: [],
                status_reason: null,
                runtime_status: "ready",
                tags: {},
                uid: "setup",
                category: "synthesized",
                status: "unknown",
                status_override: null,
                timer: {},
                name: "setup",
                description: null,
                hash: 12345,
                definition_name: "setup",
              },
              {
                category: "testcase",
                uid: "testcaseUID",
                timer: {},
                description: null,
                tags: {},
                status: "unknown",
                runtime_status: "ready",
                env_status: null,
                logs: [],
                entries: [],
                status_override: null,
                name: "testcaseName",
                type: "TestCaseReport",
                parent_uids: ["TestplanUID", "MultiTestUID", "SuiteUID"],
                hash: 12345,
              },
              {
                category: "parametrization",
                description: "Parametrized testcase.",
                env_status: null,
                fix_spec_path: null,
                name: "ParametrizationName",
                parent_uids: ["TestplanUID", "MultiTestUID", "SuiteUID"],
                part: null,
                runtime_status: "ready",
                status: "unknown",
                status_override: null,
                tags: {},
                timer: {},
                uid: "ParametrizationUID",
                entries: [
                  {
                    category: "testcase",
                    description: null,
                    entries: [],
                    logs: [],
                    name: "ParametrizationName__val_1",
                    parent_uids: [
                      "TestplanUID",
                      "MultiTestUID",
                      "SuiteUID",
                      "ParametrizationUID",
                    ],
                    status: "unknown",
                    runtime_status: "ready",
                    status_override: null,
                    tags: {},
                    timer: {},
                    type: "TestCaseReport",
                    uid: "ParametrizationUID__val_1",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });

const initialReportWithEnvSuites = () =>
  complete({
    category: "testplan",
    uid: "TestplanUID",
    timer: {},
    status: "unknown",
    runtime_status: "ready",
    env_status: null,
    meta: {},
    status_override: null,
    attachments: {},
    tags_index: {},
    name: "TestplanName",
    parent_uids: [],
    type: "TestGroupReport",
    hash: 12345,
    entries: [
      {
        category: "multitest",
        uid: "MultiTestUID",
        timer: {},
        description: null,
        tags: {},
        status: "unknown",
        runtime_status: "ready",
        env_status: "STOPPED",
        part: null,
        status_override: null,
        name: "MultiTestName",
        parent_uids: ["TestplanUID"],
        type: "TestGroupReport",
        hash: 12345,
        entries: [
          {
            category: "synthesized",
            uid: "Environment Start",
            timer: {},
            description: null,
            tags: {},
            status: "unknown",
            runtime_status: "ready",
            parent_uids: ["TestplanUID", "MultiTestName"],
            type: "TestGroupReport",
            name: "Environment Start",
            hash: 12345,
            entries: [
              {
                type: "TestCaseReport",
                parent_uids: [
                  "TestplanUID",
                  "MultiTestName",
                  "Environment Start",
                ],
                logs: [],
                entries: [],
                runtime_status: "ready",
                tags: {},
                uid: "Starting",
                category: "synthesized",
                status: "unknown",
                status_override: null,
                timer: {},
                name: "Starting",
                description: "",
                hash: 12345,
              },
            ],
          },
          {
            category: "testsuite",
            uid: "SuiteUID",
            timer: {},
            description: null,
            tags: {},
            status: "unknown",
            runtime_status: "ready",
            env_status: null,
            part: null,
            status_override: null,
            name: "SuiteName",
            fix_spec_path: null,
            parent_uids: ["TestplanUID", "MultiTestUID"],
            type: "TestGroupReport",
            hash: 12345,
            entries: [
              {
                category: "testcase",
                uid: "testcaseUID",
                timer: {},
                description: null,
                tags: {},
                status: "unknown",
                runtime_status: "ready",
                env_status: null,
                logs: [],
                entries: [],
                status_override: null,
                name: "testcaseName",
                type: "TestCaseReport",
                parent_uids: ["TestplanUID", "MultiTestUID", "SuiteUID"],
                hash: 12345,
              },
            ],
          },
          {
            category: "synthesized",
            uid: "Environment Stop",
            timer: {},
            description: null,
            tags: {},
            status: "unknown",
            runtime_status: "ready",
            parent_uids: ["TestplanUID", "MultiTestUID"],
            type: "TestGroupReport",
            name: "Environment Stop",
            hash: 12345,
            entries: [
              {
                type: "TestCaseReport",
                parent_uids: [
                  "TestplanUID",
                  "MultiTestUID",
                  "Environment Stop",
                ],
                logs: [],
                entries: [],
                runtime_status: "ready",
                tags: {},
                uid: "Stopping",
                category: "synthesized",
                status: "unknown",
                status_override: null,
                timer: {},
                name: "Stopping",
                description: null,
                hash: 12345,
              },
            ],
          },
        ],
      },
    ],
  });

const API = "/api/v1/interactive/report";
const TESTS = `${API}/tests`;
const SUITES = `${TESTS}/MultiTestUID/suites`;
const CASES = `${SUITES}/SuiteUID/testcases`;
const PARAMS = `${CASES}/ParametrizationUID/parametrizations`;
const TO_SUITE = ["MultiTestUID", "SuiteUID"];

const shallow = (
  { entries, ...entry }: TestplanReport | TestGroupEntry,
  changes: Partial<TestGroupEntry> = {}
) => ({
  ...entry,
  entry_uids: entries.map(({ uid }) => uid),
  ...changes,
});

interface Named {
  name: string;
  category: string;
  entries?: Named[];
}

describe("InteractiveReport", () => {
  let mock: MockAdapter;
  let instance: RefObject<InteractiveReportComponent>;
  let location: ReturnType<typeof useLocation>;

  const LocationCapture = () => {
    location = useLocation();
    return null;
  };

  const renderReport = ({
    selection = [],
    firstGet = true,
  }: { selection?: string[]; firstGet?: boolean } = {}) => {
    instance = createRef();
    const path = ["TestplanUID", ...selection].map((uid) => base64url(uid));
    return render(
      <MemoryRouter initialEntries={[`/interactive/${path.join("/")}`]}>
        <LocationCapture />
        <Route
          path="/interactive/:uid?/:selection*"
          render={(routeProps) => (
            <InteractiveReportComponent
              {...routeProps}
              ref={instance}
              displayTime={false}
              UTCTime={false}
              poll_intervall={1000000}
              firstGet={firstGet}
            />
          )}
        />
      </MemoryRouter>
    );
  };

  const renderLoaded = async (
    report: TestplanReport,
    { selection, shows }: { selection?: string[]; shows: string }
  ) => {
    mock.onGet(API).replyOnce(200, report);
    const rendered = renderReport({ selection });
    await screen.findByText(shows);
    return rendered;
  };

  const navEntry = (name: string) =>
    within(
      screen
        .getByText(name, { selector: "a *" })
        .closest("a") as HTMLAnchorElement
    );
  const urls = (method: "get" | "post" | "put") =>
    mock.history[method].map(({ url }) => url);
  const lastPut = async () => {
    await waitFor(() => expect(mock.history.put).toHaveLength(1));
    return JSON.parse(mock.history.put[0].data);
  };
  const categories = (entries: Named[]): string[] =>
    entries.flatMap((entry) => [
      entry.category,
      ...categories(entry.entries || []),
    ]);

  beforeEach(() => {
    getDefaultStore().set(useTreeViewPreference, false);
    getDefaultStore().set(pendingEnvRequestAtom, pendingEnvRequestAtom.init);
    mock = new MockAdapter(axios);
    mock.onPut().reply(({ data }) => [200, data]);
  });

  afterEach(() => {
    mock.restore();
  });

  it("navigates to encoded extended search results", async () => {
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    act(() =>
      instance.current?.handleExtendedSearchNavigate([
        "TestplanUID",
        "MultiTestUID",
        "SuiteUID",
        "testcaseUID",
      ])
    );
    expect(location.pathname).toBe(
      "/interactive/VGVzdHBsYW5VSUQ/TXVsdGlUZXN0VUlE/U3VpdGVVSUQ/dGVzdGNhc2VVSUQ"
    );
  });

  it("requests the full report first", async () => {
    const { container } = await renderLoaded(initialReport(), {
      shows: "MultiTestName",
    });
    expect(urls("get")).toEqual([API]);
    expect(mock.history.get[0].params).toEqual({ full: true });
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("loads the report level by level", async () => {
    const report = initialReport();
    const [multitest] = report.entries;
    const suite = multitest.entries[0] as TestGroupEntry;
    const parametrization = suite.entries[2] as TestGroupEntry;
    mock.onGet(API).reply(200, shallow(report));
    mock.onGet(TESTS).reply(200, [shallow(multitest)]);
    mock.onGet(SUITES).reply(200, [shallow(suite)]);
    mock.onGet(CASES).reply(200, [suite.entries[1], shallow(parametrization)]);
    mock.onGet(PARAMS).reply(200, parametrization.entries);

    const { container } = renderReport({
      selection: TO_SUITE,
      firstGet: false,
    });
    await screen.findByText("testcaseName");

    expect(urls("get")).toEqual([API, TESTS, SUITES, CASES, PARAMS]);
    expect(visibleText(container)).toMatchSnapshot();
  });

  it.each([
    ["a multitest", [] as string[], "MultiTestName", `${TESTS}/MultiTestUID`],
    ["a suite", ["MultiTestUID"], "SuiteName", `${SUITES}/SuiteUID`],
    ["a testcase", TO_SUITE, "testcaseName", `${CASES}/testcaseUID`],
    [
      "a parametrization",
      [...TO_SUITE, "ParametrizationUID"],
      "ParametrizationName__val_1",
      `${PARAMS}/ParametrizationUID__val_1`,
    ],
  ])("runs %s", async (_, selection, name, url) => {
    await renderLoaded(initialReport(), { selection, shows: name });
    fireEvent.click(navEntry(name).getByTitle("Run tests"));

    const data = await lastPut();
    expect(urls("put")).toEqual([url]);
    expect(url.endsWith(data.uid)).toBe(true);
    expect(data.runtime_status).toBe("running");
  });

  it("does not refetch entries when the hash is unchanged", async () => {
    const report = initialReport();
    await renderLoaded(report, { shows: "MultiTestName" });
    mock.onGet(API).reply(200, shallow(report));
    await act(async () => {
      await instance.current?.getReport();
    });
    await waitFor(() => expect(mock.history.get).toHaveLength(2));
    await act(async () => {});
    expect(urls("get")).toEqual([API, API]);
    expect(screen.getByText("MultiTestName")).toBeInTheDocument();
  });

  it("shows testcase updates", async () => {
    const report = initialReport();
    const [multitest] = report.entries;
    const suite = multitest.entries[0] as TestGroupEntry;
    await renderLoaded(report, {
      selection: TO_SUITE,
      shows: "testcaseName",
    });
    const running = { runtime_status: "running" as const, hash: 54321 };
    mock.onGet(API).reply(200, shallow(report, running));
    mock.onGet(TESTS).reply(200, [shallow(multitest, running)]);
    mock.onGet(SUITES).reply(200, [shallow(suite, running)]);
    mock.onGet(CASES).reply(200, [{ ...suite.entries[1], ...running }]);

    await act(async () => {
      await instance.current?.getReport();
    });

    await waitFor(() =>
      expect(
        navEntry("testcaseName").getByTitle("Running...")
      ).toBeInTheDocument()
    );
    expect(urls("get")).toEqual([API, API, TESTS, SUITES, CASES]);
  });

  it("starts an environment", async () => {
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    fireEvent.click(navEntry("MultiTestName").getByTitle("Start environment"));

    const data = await lastPut();
    expect(urls("put")).toEqual([`${TESTS}/MultiTestUID`]);
    expect(data.uid).toBe("MultiTestUID");
    expect(data.env_status).toBe("STARTING");
  });

  it("resets the report", async () => {
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    fireEvent.click(
      screen.getByTitle("Reset all MultiTest environments and reports")
    );

    expect((await lastPut()).runtime_status).toBe("resetting");
    expect(urls("put")).toEqual([API]);
    expect(screen.getByTitle("Resetting...")).toBeInTheDocument();
  });

  it("runs all tests", async () => {
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    fireEvent.click(screen.getByTitle("Run all tests"));

    const data = await lastPut();
    expect(urls("put")).toEqual([API]);
    expect(data.runtime_status).toBe("running");
    expect(data.entries).not.toBeDefined();
  });

  it("stops polling and asks for the new token on 401", async () => {
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    mock.onGet(API).reply(401);
    vi.useFakeTimers();
    await act(async () => {
      await instance.current?.getReport();
    });
    vi.runOnlyPendingTimers();
    vi.useRealTimers();

    expect(instance.current?.state.error?.message).toBe(
      "Reload the page and enter the new session token."
    );
    expect(urls("get")).toEqual([API, API]);
  });

  it("reloads code with POST", async () => {
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    mock.onPost("/api/v1/interactive/reload").reply(200, {});
    await act(async () => instance.current?.reloadCode());

    expect(urls("post")).toEqual(["/api/v1/interactive/reload"]);
    expect(alert).not.toHaveBeenCalled();
  });

  it("aborts Testplan with POST after confirmation", async () => {
    vi.spyOn(window, "alert").mockImplementation(() => {});
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const close = vi.spyOn(window, "close").mockImplementation(() => {});
    await renderLoaded(initialReport(), { shows: "MultiTestName" });
    mock.onPost("/api/v1/interactive/abort").reply(200, {});
    await act(async () => instance.current?.abortTestplan());

    expect(confirm).toHaveBeenCalled();
    expect(urls("post")).toEqual(["/api/v1/interactive/abort"]);
    expect(close).toHaveBeenCalled();
  });

  describe("with a filter", () => {
    const filters: SearchTerm[] = [{ type: "regexp", search: "MultiTest" }];

    it.each(["", "MultiTest"])(
      "runs only real tests when the text is '%s'",
      async (text) => {
        await renderLoaded(initialReportWithEnvSuites(), {
          shows: "MultiTestName",
        });
        act(() => instance.current?.handleNavFilter({ text, filters }));
        act(() => instance.current?.runAll());

        const data = await lastPut();
        expect(urls("put")).toEqual([API]);
        expect(data.runtime_status).toBe("running");
        expect(data.entries.map(({ name }: Named) => name)).toEqual([
          "MultiTestName",
        ]);
        expect(categories(data.entries)).toEqual([
          "multitest",
          "testsuite",
          "testcase",
        ]);
      }
    );

    it("runs one multitest without synthesized entries", async () => {
      await renderLoaded(initialReportWithEnvSuites(), {
        shows: "MultiTestName",
      });
      act(() =>
        instance.current?.handleNavFilter({ text: "MultiTest", filters })
      );
      fireEvent.click(navEntry("MultiTestName").getByTitle("Run tests"));

      const data = await lastPut();
      expect(urls("put")).toEqual([`${TESTS}/MultiTestUID`]);
      expect(categories(data.entries)).toEqual(["testsuite", "testcase"]);
    });
  });
});
