/**
 * InteractiveReport: Renders an Interactive report, which is used to control
 * test environments and run tests interactively. Requires the Testplan
 * interactive API backend to be running.
 */
// React needs to be in scope for JSX
import React, { type MouseEvent } from "react";
import { StyleSheet, css } from "aphrodite";
import axios from "axios";
import { Redirect } from "react-router-dom";
import base64url from "base64url";
import { useAtomValue } from "jotai";
import _ from "lodash";

import BaseReport, { initialReportState } from "./BaseReport";
import type { ReportProps, ReportRouteProps, ReportState } from "./BaseReport";
import { generateSelectionPath } from "./path";
import Toolbar from "../Toolbar/Toolbar";
import {
  ReloadButton,
  ResetButton,
  AbortButton,
  RunAllButton,
  SaveButton,
} from "../Toolbar/InteractiveButtons";
import NavBreadcrumbs from "../Nav/NavBreadcrumbs";
import Nav from "../Nav/Nav";
import { INTERACTIVE_COL_WIDTH, ENV_STATUSES } from "../Common/defaults";
import { FakeInteractiveReport } from "../Common/sampleReports";
import {
  PropagateIndices,
  GetReportState,
  CenterPane,
  GetSelectedEntries,
  filterReport,
  getSelectedUIDsFromPath,
  isReportLeaf,
} from "./reportUtils";
import { GetNavBreadcrumbs } from "../Nav/navUtils";

import { encodeURIComponent2, parseToJson } from "../Common/utils";

import { POLL_MS, CATEGORIES } from "../Common/defaults";
import { AssertionContext, pendingEnvRequestAtom } from "../Common/context";
import type { PendingEnvRequest } from "../Common/context";
import type {
  ReportEntry,
  ReportItem,
  RuntimeStatus,
  TestCaseEntry,
  TestGroupEntry,
  TestplanReport,
} from "../Common/types";
import { ErrorBoundary } from "../Common/ErrorBoundary";
import {
  displayTimeInfoPreference,
  timeInfoUTCPreference,
} from "../UserSettings/UserSettings";

const api_prefix = "/api/v1/interactive";

/** Entry without its children, as the API sends it. */
type ShallowGroup = Omit<TestGroupEntry, "entries">;

/** Name and category only, for a filtered run. */
interface PrunedEntry {
  name: string;
  category: string;
  entries?: PrunedEntry[];
}

/** Entry as sent to the API. */
type ShallowEntry = Omit<ReportItem, "entries" | "type"> & {
  type?: ReportItem["type"];
  entry_uids?: string[];
  entries?: PrunedEntry[];
};

/**
 * Interactive report viewer. As opposed to a batch report, an interactive
 * report starts off with no test results and fills up with results as
 * the tests are run interactively. Tests can be run by clicking buttons in
 * the UI.
 */
const InteractiveReport = (props: ReportRouteProps) => {
  const displayTimeInfo = useAtomValue(displayTimeInfoPreference);
  const pendingEnvRequest = useAtomValue(pendingEnvRequestAtom);
  const UTCTimeInfo = useAtomValue(timeInfoUTCPreference);
  return (
    <InteractiveReportComponent
      {...props}
      displayTime={displayTimeInfo}
      pendingEnvRequest={pendingEnvRequest}
      UTCTime={UTCTimeInfo}
    />
  );
};

interface InteractiveReportProps extends ReportProps {
  pendingEnvRequest?: PendingEnvRequest;
  poll_intervall?: number;
  /** Whether the full report is still needed */
  firstGet?: boolean;
}

interface InteractiveReportState extends ReportState {
  resetting: boolean;
  reloading: boolean;
  running: boolean;
  aborting: boolean;
}

class InteractiveReportComponent extends BaseReport<
  InteractiveReportProps,
  InteractiveReportState
> {
  firstGet: boolean;

  constructor(props: InteractiveReportProps) {
    super(props);
    this.setReport = this.setReport.bind(this);
    this.getReport = this.getReport.bind(this);
    this.resetAssertionStatus = this.resetAssertionStatus.bind(this);
    this.resetReport = this.resetReport.bind(this);
    this.abortTestplan = this.abortTestplan.bind(this);
    this.runAll = this.runAll.bind(this);
    this.reloadCode = this.reloadCode.bind(this);
    this.envCtrlCallback = this.envCtrlCallback.bind(this);
    this.handleClick = this.handleClick.bind(this);
    this.handleExtendedSearchNavigate =
      this.handleExtendedSearchNavigate.bind(this);
    this.firstGet = props.firstGet ?? true;

    this.state = {
      ...initialReportState,
      navWidth: `${INTERACTIVE_COL_WIDTH}em`,
      resetting: false,
      reloading: false,
      running: false,
      aborting: false,
    };
  }

  setReport(report: TestplanReport) {
    const processedReport = PropagateIndices(report);
    const filteredReport = filterReport(
      processedReport,
      this.state.filteredReport.filter
    );
    this.setState({
      report: processedReport,
      filteredReport,
      loading: false,
    });
  }

  /**
   * reset the expand status of assertions
   */
  resetAssertionStatus() {
    this.setState((prev) => {
      const assertionStatus = prev.assertionStatus;
      assertionStatus.assertions = {};
      return { ...prev, assertionStatus };
    });
  }

  /**
   * Fetch the Testplan interactive report and start polling for updates.
   *
   * If running in dev mode we just display a fake report.
   */
  getReport() {
    if (this.state.aborting) {
      this.setError({ message: "Server is aborting ..." });
      return;
    }
    if (this.props.match.params.uid === "_dev") {
      setTimeout(() => this.setReport(FakeInteractiveReport), 1500);
    } else {
      const url = "/api/v1/interactive/report";
      const params = this.firstGet ? { full: true } : {};
      const poll = () =>
        setTimeout(this.getReport, this.props.poll_intervall || POLL_MS);

      return axios
        .get(url, { params, transformResponse: parseToJson })
        .then((response) => {
          if (
            response.data.runtime_status === "ready" ||
            response.data.runtime_status === "finished" ||
            response.data.runtime_status === "not_run"
          ) {
            if (this.state.resetting) {
              this.setState({ resetting: false });
            }
            if (this.state.running) {
              this.setState({ running: false });
            }
          }
          if (this.firstGet) {
            this.setReport(response.data);
            this.firstGet = false;
          } else if (
            !this.state.report ||
            this.state.report.hash !== response.data.hash
          ) {
            return this.getTests().then((tests) => {
              const rawReport = { ...response.data, entries: tests };
              this.setReport(rawReport);
            });
          }
        })
        .then(poll, (error) => {
          if (error.response?.status === 401) {
            this.setError({
              message: "Reload the page and enter the new session token.",
            });
            return;
          }
          this.setError(error);
          poll();
        });
    }
  }

  /**
   * Get the top-level Tests, including their suites and testcases, from the
   * backend.
   */
  getTests(): Promise<TestGroupEntry[]> {
    return axios
      .get<ShallowGroup[]>("/api/v1/interactive/report/tests", {
        transformResponse: parseToJson,
      })
      .then((response) => {
        return Promise.all(
          response.data.map((newTest) => {
            const existingTest =
              this.state.report &&
              this.state.report.entries.find(
                (entry) => entry.uid === newTest.uid
              );

            if (!existingTest || existingTest.hash !== newTest.hash) {
              return this.getSuites(newTest, existingTest).then((suites) => ({
                ...newTest,
                entries: suites,
              }));
            } else {
              return existingTest;
            }
          })
        );
      });
  }

  /**
   * Get the suites owned by a particular test from the backend.
   */
  getSuites(
    newTest: ShallowGroup,
    existingTest?: TestGroupEntry | null
  ): Promise<ReportEntry[]> {
    const encoded_test_uid = encodeURIComponent2(newTest.uid);
    return axios
      .get<ShallowGroup[]>(
        `/api/v1/interactive/report/tests/${encoded_test_uid}/suites`,
        {
          transformResponse: parseToJson,
        }
      )
      .then((response) => {
        return Promise.all(
          response.data.map((newSuite) => {
            const existingSuite =
              existingTest &&
              existingTest.entries.find((entry) => entry.uid === newSuite.uid);

            if (!existingSuite || existingSuite.hash !== newSuite.hash) {
              return this.getTestCases(newTest, newSuite, existingSuite).then(
                (testcases) => ({ ...newSuite, entries: testcases })
              );
            } else {
              return existingSuite;
            }
          })
        );
      });
  }

  /**
   * Get the testcases owned by a particular test suite from the backend.
   */
  getTestCases(
    test: ShallowGroup,
    newSuite: ShallowGroup,
    existingSuite?: ReportEntry | null
  ): Promise<ReportEntry[]> {
    const encoded_test_uid = encodeURIComponent2(test.uid);
    const encoded_suite_uid = encodeURIComponent2(newSuite.uid);
    return axios
      .get<(TestCaseEntry | ShallowGroup)[]>(
        `/api/v1/interactive/report/tests/${encoded_test_uid}/suites/` +
          `${encoded_suite_uid}/testcases`,
        { transformResponse: parseToJson }
      )
      .then((response) => {
        return Promise.all(
          response.data.map((newTestCase) => {
            switch (newTestCase.category) {
              case CATEGORIES.testcase:
              case CATEGORIES.synthesized:
                return newTestCase as TestCaseEntry;

              case CATEGORIES.parametrization: {
                const existingParametrization =
                  existingSuite &&
                  !isReportLeaf(existingSuite) &&
                  existingSuite.entries.find(
                    (entry) => entry.uid === newTestCase.uid
                  );

                if (
                  !existingParametrization ||
                  existingParametrization.hash !== newTestCase.hash
                ) {
                  return this.getParametrizations(
                    test,
                    newSuite,
                    newTestCase
                  ).then((parametrizations) => ({
                    ...(newTestCase as ShallowGroup),
                    entries: parametrizations,
                  }));
                } else {
                  return existingParametrization;
                }
              }

              default:
                throw new Error(
                  "Unexpected testcase category: " + newTestCase.category
                );
            }
          })
        );
      });
  }

  /**
   * Get the parametrizations owned by a particular testcase from the backend.
   */
  getParametrizations(
    test: ShallowGroup,
    suite: ShallowGroup,
    testcase: { uid: string }
  ): Promise<TestCaseEntry[]> {
    const encoded_test_uid = encodeURIComponent2(test.uid);
    const encoded_suite_uid = encodeURIComponent2(suite.uid);
    const encoded_testcase_uid = encodeURIComponent2(testcase.uid);
    return axios
      .get(
        `/api/v1/interactive/report/tests/${encoded_test_uid}/suites/` +
          `${encoded_suite_uid}/testcases/${encoded_testcase_uid}/parametrizations`,
        { transformResponse: parseToJson }
      )
      .then((response) => response.data);
  }

  /**
   * Request to update an entry in the report via PUT.
   */
  putUpdatedReportEntry(updatedReportEntry: ShallowEntry) {
    const apiUrl = this.getApiUrl(updatedReportEntry);
    return axios
      .put(apiUrl, updatedReportEntry, { transformResponse: parseToJson })
      .then((response) => {
        if (response.data.errmsg) {
          console.error(response.data);
          alert(response.data.errmsg);
        } else {
          // Do not update report hash here.
          response.data.hash = updatedReportEntry.hash;
          this.setShallowReportEntry(response.data);
        }
      })
      .catch((error) => this.setState({ error: error }));
  }

  /**
   * Get the API URL for requesting to update the state of a report entry.
   */
  getApiUrl(updatedReportEntry: ShallowEntry) {
    const parentUids = updatedReportEntry.parent_uids;
    if (!parentUids) {
      throw new Error("Missing parent entries");
    }
    switch (parentUids.length) {
      case 0:
        return api_prefix + "/report";

      case 1: {
        const test_uid = encodeURIComponent2(updatedReportEntry.uid);
        return api_prefix + `/report/tests/${test_uid}`;
      }

      case 2: {
        const test_uid = encodeURIComponent2(parentUids[1]);
        const suite_uid = encodeURIComponent2(updatedReportEntry.uid);

        return api_prefix + `/report/tests/${test_uid}/suites/${suite_uid}`;
      }

      case 3: {
        const test_uid = encodeURIComponent2(parentUids[1]);
        const suite_uid = encodeURIComponent2(parentUids[2]);
        const testcase_uid = encodeURIComponent2(updatedReportEntry.uid);

        return (
          api_prefix +
          (`/report/tests/${test_uid}` +
            `/suites/${suite_uid}` +
            `/testcases/${testcase_uid}`)
        );
      }

      case 4: {
        const test_uid = encodeURIComponent2(parentUids[1]);
        const suite_uid = encodeURIComponent2(parentUids[2]);
        const testcase_uid = encodeURIComponent2(parentUids[3]);
        const param_uid = encodeURIComponent2(updatedReportEntry.uid);

        return (
          api_prefix +
          (`/report/tests/${test_uid}` +
            `/suites/${suite_uid}` +
            `/testcases/${testcase_uid}` +
            `/parametrizations/${param_uid}`)
        );
      }

      default:
        throw new Error("Unexpected number of parent entries: " + parentUids);
    }
  }

  /**
   * Update an entry in the report.
   */
  setShallowReportEntry(shallowReportEntry: ShallowEntry) {
    this.setState(({ report }) => ({
      report: report && this.updateReportEntryRecur(shallowReportEntry, report),
    }));
  }

  /**
   * Update a single entry in the report tree recursively. This function
   * returns a new report object, it does not mutate the current report.
   */
  updateReportEntryRecur<T extends ReportItem>(
    shallowReportEntry: ShallowEntry,
    currEntry: T,
    depth = 0
  ): T {
    const parentUids = shallowReportEntry.parent_uids || [];
    if (depth > parentUids.length) {
      throw new Error("Recursed too far down...");
    }
    if (depth === parentUids.length) {
      return shallowReportEntry.uid === currEntry.uid
        ? this.unshallowReportEntry(shallowReportEntry, currEntry)
        : currEntry;
    }
    if (currEntry.uid !== parentUids[depth] || isReportLeaf(currEntry)) {
      return currEntry;
    }
    const entries: ReportEntry[] = currEntry.entries;
    return {
      ...currEntry,
      hash: null, // clear the hash on the path down to the change, as we
      // do not know what it would be safe bet to set null
      entries: entries.map((entry) =>
        this.updateReportEntryRecur(shallowReportEntry, entry, depth + 1)
      ),
    };
  }

  /**
   * Convert a shallow report entry to an "unshallow" one with embedded
   * entries, by stealing the entries (and some other metadata) from
   * the current entry.
   */
  unshallowReportEntry<T extends ReportItem>(
    { entry_uids, ...shallowReportEntry }: ShallowEntry,
    currReportEntry: T
  ): T {
    return {
      ...currReportEntry,
      ...shallowReportEntry,
      entries: currReportEntry.entries,
      tags: currReportEntry.tags,
      tags_index: currReportEntry.tags_index,
      name_type_index: currReportEntry.name_type_index,
      uids: currReportEntry.uids,
      counter: currReportEntry.counter,
      // Stale after a status change
      action: undefined,
    };
  }

  /**
   * Handle the play/reset buttons being clicked on a Nav entry.
   */
  handleClick(e: MouseEvent, reportEntry: ReportEntry, action: RuntimeStatus) {
    e.preventDefault();
    e.stopPropagation();
    const updatedReportEntry = {
      ...this.shallowReportEntry(reportEntry),
      runtime_status: action,
    };
    this.putUpdatedReportEntry(updatedReportEntry);
  }

  /**
   * Handle an environment toggle button being clicked on a Nav entry.
   *
   * @param e - Click event
   * @param reportEntry - entry in the report whose environment
   *                                   has been toggled.
   * @param action - What action to take on the environment, expected
   *                          to be one of "start" or "stop".
   */
  envCtrlCallback(
    e: MouseEvent,
    reportEntry: ReportEntry,
    action: "start" | "stop"
  ) {
    e.preventDefault();
    e.stopPropagation();
    const updatedReportEntry = {
      ...this.shallowReportEntry(reportEntry),
      env_status: this.actionToEnvStatus(action),
    };
    this.putUpdatedReportEntry(updatedReportEntry);
  }

  /**
   * Convert an environment action into a requested environment status.
   *
   * @param action - environment action, one of "start" or "stop".
   * @return env_status value to use in API request.
   */
  actionToEnvStatus(action: "start" | "stop") {
    switch (action) {
      case "start":
        return ENV_STATUSES.starting;

      case "stop":
        return ENV_STATUSES.stopping;

      default:
        throw new Error("Invalid action: " + action);
    }
  }

  /**
   * Prunes the report entry recursively so that only name, category, and
   * entries attributes are preserved.
   */
  pruneReportEntry(reportEntry: ReportEntry): PrunedEntry | null {
    const { name, category } = reportEntry;
    if (category === "synthesized") {
      return null;
    }
    const pruneEntry: PrunedEntry = { name, category };

    if (!isReportLeaf(reportEntry) && !_.isEmpty(reportEntry.entries)) {
      pruneEntry.entries = this.pruneReportEntries(reportEntry.entries);
    }

    return pruneEntry;
  }

  pruneReportEntries(entries: ReportEntry[]) {
    return entries.flatMap((entry) => this.pruneReportEntry(entry) || []);
  }

  /**
   * Shallow copy of a report entry, by replacing the "entries" attribute
   * with an array of entry UIDs if no filter is present.
   * In case there is a non-empty filter text, the entries attribute is pruned.
   */
  shallowReportEntry(reportEntry: ReportItem): ShallowEntry {
    const { entries, ...shallowEntry } = reportEntry;

    if (isReportLeaf(reportEntry)) {
      return shallowEntry;
    }

    const filter = this.state.filteredReport.filter;
    return {
      ...shallowEntry,
      entry_uids: reportEntry.entries.map((entry) => entry.uid),
      ...((filter.text || filter.filters?.length) && {
        entries: this.pruneReportEntries(reportEntry.entries),
      }),
    };
  }

  /**
   * Send request of start all tests to server.
   */
  runAll() {
    const { report } = this.state.filteredReport;
    if (!report) {
      return;
    }
    if (
      this.state.resetting ||
      this.state.reloading ||
      this.state.aborting ||
      this.state.running ||
      this.props.pendingEnvRequest
    ) {
      alert("There is a pending request, please wait!");
    } else {
      const updatedReportEntry = {
        ...this.shallowReportEntry(report),
        runtime_status: "running" as const,
      };
      this.putUpdatedReportEntry(updatedReportEntry);
      this.setState({ running: true });
    }
  }

  /**
   * Reset the report state to "resetting" and request the change to server.
   */
  resetReport() {
    const { report } = this.state;
    if (
      !report ||
      this.state.resetting ||
      this.state.reloading ||
      this.state.aborting ||
      this.state.running
    ) {
      return;
    } else {
      const updatedReportEntry = {
        ...this.shallowReportEntry(report),
        runtime_status: "resetting" as const,
      };
      this.putUpdatedReportEntry(updatedReportEntry);
      this.setState({ resetting: true });
    }
  }

  /**
   * Send request of reloading report to server.
   */
  reloadCode() {
    if (
      this.state.resetting ||
      this.state.reloading ||
      this.state.aborting ||
      this.state.running
    ) {
      return;
    }
    const startTime = Date.now();
    this.setState({ reloading: true });
    this.resetAssertionStatus();
    return axios
      .post(`${api_prefix}/reload`)
      .then((response) => {
        if (response.data.errmsg) {
          alert(response.data.errmsg);
          console.error(response.data);
        }
        const duration = Date.now() - startTime;
        if (duration < 1000) {
          setTimeout(() => {
            this.setState({ reloading: false });
          }, 1000);
        } else {
          this.setState({ reloading: false });
        }
        return;
      })
      .catch((error) => {
        alert("Cannot reload when there is test not finished.");
        setTimeout(() => {
          this.setState({ reloading: false });
        }, 1000);
      });
  }

  /**
   * Send request of aborting Testing to server.
   */
  abortTestplan() {
    if (this.state.aborting) {
      return;
    }
    if (!window.confirm("Abort Testplan ?")) {
      return;
    }
    this.setState({ aborting: true });
    return axios
      .post(`${api_prefix}/abort`)
      .then((response) => {
        if (response.data.errmsg) {
          alert(response.data.errmsg);
          console.error(response.data);
          this.setState({ aborting: false });
        } else {
          alert("Testplan aborted, please close this windows.");
          this.setError({ message: "Server aborted !!!" });
          window.close();
        }
      })
      .catch((error) => {
        alert("Unknown error, please close this windows.");
        this.setError({ message: "Cannot connect to server !!!" });
        window.close();
      });
  }

  /**
   * Handle navigation from extended search.
   * @param uids - Array of UIDs from report root to target entry
   */
  handleExtendedSearchNavigate(uids: string[]) {
    if (uids.length === 0) return;
    const newPath = generateSelectionPath(
      this.props.match.path,
      uids.map((uid) => base64url(uid))
    );
    this.props.history.push(newPath);
  }

  /**
   * Render the InteractiveReport component based on its current state.
   */
  render() {
    if (this.props.match.params.uid === undefined && this.state.report) {
      return (
        <Redirect
          to={generateSelectionPath(this.props.match.path, [
            base64url(this.state.report.uid),
          ])}
        />
      );
    }

    const noop = () => undefined;
    const { reportStatus, reportFetchMessage } = GetReportState(this.state);
    const selectedEntries = GetSelectedEntries(
      getSelectedUIDsFromPath(this.props.match.params, base64url.decode),
      this.state.filteredReport.report
    );
    const centerPane = (
      <CenterPane
        key={`center-pane-${selectedEntries
          .map((entry) => entry.hash)
          .join(",")}`}
        reportState={this.state}
        reportFetchMessage={reportFetchMessage}
        reportUid={null}
        selectedEntries={selectedEntries}
        displayTime={this.props.displayTime}
        UTCTime={this.props.UTCTime}
      />
    );

    return (
      <div className={css(styles.interactiveReport)}>
        <Toolbar
          filterBoxWidth={this.state.navWidth}
          filterText={this.state.filteredReport.filter.text}
          status={reportStatus}
          report={this.state.report}
          expandStatus={this.state.assertionStatus.globalExpand.status}
          updateExpandStatusFunc={this.updateGlobalExpand}
          handleNavFilter={this.handleNavFilter}
          updateFilterFunc={noop}
          updateTagsDisplayFunc={noop}
          onExtendedSearchNavigate={this.handleExtendedSearchNavigate}
          extraButtons={[
            <ReloadButton
              key="reload-button"
              reloading={this.state.reloading}
              reloadCbk={this.reloadCode}
            />,
            <RunAllButton
              key="runall-button"
              running={this.state.running}
              runAllCbk={this.runAll}
              filter={this.state.filteredReport.filter.text}
            />,
            <ResetButton
              key="reset-button"
              resetting={this.state.resetting}
              resetStateCbk={this.resetReport}
            />,
            <AbortButton
              key="abort-button"
              aborting={this.state.aborting}
              abortCbk={this.abortTestplan}
            />,
            <SaveButton key="save-button" />,
          ]}
        />
        <NavBreadcrumbs
          entries={GetNavBreadcrumbs(selectedEntries)}
          url={this.props.match.path}
          uidEncoder={base64url}
        />
        <div
          style={{
            display: "flex",
            flex: "1",
            overflowY: "auto",
          }}
        >
          <Nav
            interactive={true}
            navListWidth={this.state.navWidth}
            report={this.state.filteredReport.report}
            selected={selectedEntries}
            filter={null}
            displayTags={false}
            displayTime={this.props.displayTime}
            // envCtrlCallback and handleClick are passed down to InteractiveNav
            handleClick={this.handleClick}
            envCtrlCallback={this.envCtrlCallback}
            handleColumnResizing={this.handleColumnResizing}
            url={this.props.match.path}
          />
          <AssertionContext.Provider value={this.state.assertionStatus}>
            <ErrorBoundary>{centerPane}</ErrorBoundary>
          </AssertionContext.Provider>
        </div>
      </div>
    );
  }
}

const styles = StyleSheet.create({
  interactiveReport: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
  },
});

export default InteractiveReport;
export { InteractiveReportComponent };
