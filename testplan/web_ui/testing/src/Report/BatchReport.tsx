// React needs to be in scope for JSX
import React from "react";
import { StyleSheet, css } from "aphrodite";
import axios from "axios";
import _ from "lodash";

import {
  parseToJson,
  globalViewPanel,
  generateURLWithParameters,
} from "../Common/utils";
import type { ViewType } from "../Common/defaults";
import type { Assertion, Status, TestplanReport } from "../Common/types";
import BaseReport, { initialReportState } from "./BaseReport";
import type { ReportProps, ReportRouteProps, ReportState } from "./BaseReport";
import Toolbar from "../Toolbar/Toolbar";
import NavBreadcrumbs from "../Nav/NavBreadcrumbs";
import Nav from "../Nav/Nav";
import {
  PropagateIndices,
  GetReportState,
  CenterPane,
  GetSelectedEntries,
  MergeSplittedReport,
  findFirstFailure,
  filterReport,
  getSelectedUIDsFromPath,
  applyPartsMerge,
} from "./reportUtils";
import { generateSelectionPath } from "./path";

import { COLUMN_WIDTH, defaultFixSpec } from "../Common/defaults";
import { AssertionContext } from "../Common/context";
import {
  fakeReportAssertions,
  fakeReportAssertionsError,
} from "../Common/fakeReport";
import { ErrorBoundary } from "../Common/ErrorBoundary";
import { useAtomValue } from "jotai";
import {
  displayTimeInfoPreference,
  timeInfoUTCPreference,
  mergeMultitestPartsPreference,
} from "../UserSettings/UserSettings";

/**
 * BatchReport component:
 *   * fetch Testplan report.
 *   * display messages when loading report or error in report.
 *   * render toolbar, nav & assertion components.
 */

const BatchReport = (props: ReportRouteProps) => {
  const displayTimeInfo = useAtomValue(displayTimeInfoPreference);
  const UTCTimeInfo = useAtomValue(timeInfoUTCPreference);
  const mergeParts = useAtomValue(mergeMultitestPartsPreference);
  return (
    <BatchReportComponent
      {...props}
      displayTime={displayTimeInfo}
      UTCTime={UTCTimeInfo}
      mergeParts={mergeParts}
    />
  );
};

type BatchReportProps = ReportProps & { mergeParts: boolean };

interface BatchReportState extends ReportState {
  filter: Status[] | null;
  displayTags: boolean;
  currentPanelView: ViewType;
}

class BatchReportComponent extends BaseReport<
  BatchReportProps,
  BatchReportState
> {
  constructor(props: BatchReportProps) {
    super(props);
    this.setReport = this.setReport.bind(this);
    this.getReport = this.getReport.bind(this);
    this.updateTagsDisplay = this.updateTagsDisplay.bind(this);
    this.updateFilter = this.updateFilter.bind(this);
    this.updatePanelView = this.updatePanelView.bind(this);
    this.handleExtendedSearchNavigate =
      this.handleExtendedSearchNavigate.bind(this);

    this.state = {
      ...initialReportState,
      navWidth: `${COLUMN_WIDTH}em`,
      filter: null,
      displayTags: false,
      currentPanelView: globalViewPanel(),
    };
  }

  setReport(report: TestplanReport) {
    const processedReport = PropagateIndices(report);
    const filteredReport = filterReport(
      processedReport,
      this.state.filteredReport.filter
    );
    const firstFailedUID =
      filteredReport.report.status === "failed" ||
      filteredReport.report.status === "error"
        ? findFirstFailure(filteredReport.report)
        : [filteredReport.report.uid];

    const redirectPath = this.props.match.params.selection
      ? null
      : generateSelectionPath(this.props.match.path, firstFailedUID);

    if (redirectPath) {
      this.props.history.replace(redirectPath);
    }

    this.setState({
      report: processedReport,
      filteredReport,
      loading: false,
    });
  }

  /**
   * Fetch the Testplan report.
   *   * Get the UID from the URL.
   *   * Handle UID errors.
   *   * Make a GET request for the Testplan report.
   *   * Handle error response.
   * @public
   */
  getReport() {
    // Inspect the UID to determine the report to render. As a special case,
    // we will display a fake report for development purposes.
    const uid = this.props.match.params.uid ?? "";
    axios
      .get("/api/v1/metadata/fix-spec/tags")
      .then((metadataRes) => {
        defaultFixSpec.tags = metadataRes.data || {};
      })
      .catch((error) => {
        console.log(error);
      });
    switch (uid) {
      case "_dev":
        setTimeout(
          () => this.setReport(this.updateReportUID(fakeReportAssertions, uid)),
          1500
        );
        break;
      case "_dev_error":
        setTimeout(
          () =>
            this.setReport(
              this.updateReportUID(fakeReportAssertionsError, uid)
            ),
          1500
        );
        break;
      default:
        axios
          .get(`/api/v1/reports/${uid}`)
          .then((response) => {
            const rawReport = response.data;
            if (rawReport.version === 2) {
              const assertionsReq = axios.get<Record<string, Assertion[]>>(
                `/api/v1/reports/${uid}/attachments/` +
                  `${rawReport.assertions_file}`,
                { transformResponse: parseToJson }
              );
              const structureReq = axios.get(
                `/api/v1/reports/${uid}/attachments/` +
                  `${rawReport.structure_file}`,
                { transformResponse: parseToJson }
              );
              Promise.all([assertionsReq, structureReq])
                .then(([assertionsRes, structureRes]) => {
                  if (!assertionsRes.data) {
                    console.error(assertionsRes);
                    alert(
                      "Failed to parse assertion datails!\n" +
                        "Please report this issue to the Testplan team."
                    );
                  }
                  const mergedReport = MergeSplittedReport(
                    rawReport,
                    assertionsRes.data,
                    structureRes.data
                  );
                  this.setReport(this.updateReportUID(mergedReport, uid));
                })
                .catch(this.setError);
            } else if (rawReport.version >= 3) {
              axios
                .get(
                  `/api/v1/reports/${uid}/attachments/${rawReport.structure_file}`,
                  { transformResponse: parseToJson }
                )
                .then((structureRes) => {
                  if (!structureRes.data) {
                    console.error(structureRes);
                    alert(
                      "Failed to parse report structure!\n" +
                        "Please report this issue to the Testplan team."
                    );
                  }
                  const mergedReport = MergeSplittedReport(
                    rawReport,
                    null,
                    structureRes.data
                  );
                  this.setReport(this.updateReportUID(mergedReport, uid));
                })
                .catch(this.setError);
            } else {
              this.setReport(this.updateReportUID(rawReport, uid));
            }
          })
          .catch(this.setError);
        break;
    }
  }

  updateReportUID(report: TestplanReport, uid: string) {
    return { ...report, uid };
  }

  /**
   * Update the global filter state of the entry.
   *
   * @param filter - array of status strings to include.
   * @public
   */
  updateFilter(filter: Status[]) {
    this.setState({ filter: filter });
  }

  /**
   * Update tag display of each navigation entry.
   *
   * @param displayTags.
   * @public
   */
  updateTagsDisplay(displayTags: boolean) {
    this.setState({ displayTags: displayTags });
  }

  /**
   * Update view type of the right panel.
   *
   * @param view_type.
   * @public
   */
  updatePanelView(view_type: ViewType) {
    this.setState({ currentPanelView: view_type });
    const newUrl = generateURLWithParameters(
      window.location,
      window.location.pathname,
      { view: view_type }
    );
    this.props.history.push(newUrl);
  }

  /**
   * Handle navigation from extended search.
   * @param uids - Array of UIDs from report root to target entry
   */
  handleExtendedSearchNavigate(uids: string[]) {
    if (uids.length === 0) return;
    const newPath = generateSelectionPath(this.props.match.path, uids);
    this.props.history.push(newPath);
  }

  render() {
    const { reportStatus, reportFetchMessage } = GetReportState(this.state);

    if (this.state.report && this.state.report.name) {
      window.document.title = this.state.report.name;
    }

    const displayReport = this.props.mergeParts
      ? applyPartsMerge(this.state.filteredReport.report)
      : this.state.filteredReport.report;

    const selectedEntries = GetSelectedEntries(
      getSelectedUIDsFromPath(this.props.match.params),
      displayReport
    );

    const selectedEntry = _.last(selectedEntries);
    if (selectedEntry) {
      window.document.title = `${selectedEntry.name} | \
                               ${selectedEntries
                                 .slice(0, -1)
                                 .map((entry) => entry.name)
                                 .join(" > ")}`;
    }

    const centerPane = (
      <CenterPane
        key={`center-pane-${this.props.match.params.selection}`}
        reportState={this.state}
        reportFetchMessage={reportFetchMessage}
        reportUid={this.props.match.params.uid}
        selectedEntries={selectedEntries}
        displayTime={this.props.displayTime}
        UTCTime={this.props.UTCTime}
        reportVersion={this.state.report?.version || 0}
      />
    );

    return (
      <div className={css(styles.batchReport)}>
        <Toolbar
          filterBoxWidth={this.state.navWidth}
          filterText={this.state.filteredReport.filter.text}
          status={reportStatus}
          report={this.state.report}
          expandStatus={this.state.assertionStatus.globalExpand.status}
          updateExpandStatusFunc={this.updateGlobalExpand}
          handleNavFilter={this.handleNavFilter}
          updateFilterFunc={this.updateFilter}
          updateTagsDisplayFunc={this.updateTagsDisplay}
          current_pannel={this.state.currentPanelView}
          switchPanelViewFunc={this.updatePanelView}
          onExtendedSearchNavigate={this.handleExtendedSearchNavigate}
        />
        <NavBreadcrumbs entries={selectedEntries} url={this.props.match.path} />
        <div
          style={{
            display: "flex",
            flex: "1",
            overflowY: "auto",
          }}
        >
          <Nav
            interactive={false}
            navListWidth={this.state.navWidth}
            report={displayReport}
            selected={selectedEntries}
            filter={this.state.filter}
            displayTags={this.state.displayTags}
            displayTime={this.props.displayTime}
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
  batchReport: {
    /** overflow will hide dropdown div */
    // overflow: 'hidden'
    display: "flex",
    flexDirection: "column",
    height: "100%",
  },
});

export default BatchReport;
export { BatchReportComponent };
