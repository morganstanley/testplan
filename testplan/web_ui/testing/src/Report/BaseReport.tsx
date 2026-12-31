import React from "react";
import type { RouteComponentProps } from "react-router-dom";

import { filterReport } from "./reportUtils";
import { defaultAssertionStatus } from "../Common/context";
import type { AssertionStatus } from "../Common/context";
import type { ExpandStatus } from "../Common/defaults";
import type { TestplanReport } from "../Common/types";
import { generateURLWithParameters } from "../Common/utils";
import type { NavFilter } from "./reportFilter";

export type ReportRouteProps = Pick<
  RouteComponentProps<{ uid?: string; selection?: string }>,
  "match" | "history"
>;

export interface ReportProps extends ReportRouteProps {
  displayTime: boolean;
  UTCTime: boolean;
}

export interface ReportState {
  navWidth: string;
  report: TestplanReport | null;
  filteredReport: { filter: NavFilter; report: TestplanReport | null };
  loading: boolean;
  error: { message: string } | null;
  assertionStatus: AssertionStatus;
}

export const initialReportState: ReportState = {
  navWidth: "",
  report: null,
  filteredReport: {
    filter: { text: null, filters: null },
    report: null,
  },
  loading: false,
  error: null,
  assertionStatus: defaultAssertionStatus,
};

/**
 * BaseReport component.
 *
 */
abstract class BaseReport<
  P extends ReportProps,
  S extends ReportState
> extends React.Component<P, S> {
  constructor(props: P) {
    super(props);
    this.setError = this.setError.bind(this);
    this.handleColumnResizing = this.handleColumnResizing.bind(this);
    this.updateAssertionStatus = this.updateAssertionStatus.bind(this);
    this.updateGlobalExpand = this.updateGlobalExpand.bind(this);
    this.handleNavFilter = this.handleNavFilter.bind(this);

    defaultAssertionStatus.updateAssertionStatus = this.updateAssertionStatus;
    defaultAssertionStatus.updateGlobalExpand = this.updateGlobalExpand;
  }

  setError(error: { message: string }) {
    console.log(error);
    this.setState((prev) => ({ ...prev, error, loading: false }));
  }

  abstract getReport(): void;

  /**
   * Fetch the Testplan report once the component has mounted.
   * @public
   */
  componentDidMount() {
    this.setState((prev) => ({ ...prev, loading: true }), this.getReport);
  }

  /**
   * Update the global expand status
   *
   * @param status - the new global expand status
   */
  updateGlobalExpand(status: ExpandStatus) {
    this.setState((prev) => {
      const assertionStatus = prev.assertionStatus;
      assertionStatus.globalExpand = {
        status: status,
        time: new Date().getTime(),
      };
      return { ...prev, assertionStatus };
    });
    const newUrl = generateURLWithParameters(
      window.location,
      window.location.pathname,
      { expand: status }
    );
    this.props.history.push(newUrl);
  }

  /**
   * Update the expand status of assertions
   *
   * @param uids - the array of assertion unique id
   * @param status - the new expand status of assertions
   * @public
   */
  updateAssertionStatus(uids: string[], status: ExpandStatus) {
    this.setState((prev) => {
      const assertionStatus = prev.assertionStatus;
      uids.forEach((uid) => {
        assertionStatus.assertions[uid] = {
          status: status,
          time: new Date().getTime(),
        };
      });
      return { ...prev, assertionStatus };
    });
  }

  /**
   * Handle resizing event and update NavList & Center Pane.
   */
  handleColumnResizing(navWidth: string) {
    this.setState((prev) => ({ ...prev, navWidth }));
  }

  /**
   * Handle filter expressions being typed into the filter box.
   *
   * @param filter - the parsed filter expression
   * @public
   */
  handleNavFilter(filter: NavFilter) {
    const { report } = this.state;
    const filteredReport = report
      ? filterReport(report, filter)
      : { filter, report };

    this.setState((prev) => ({ ...prev, filteredReport }));
  }
}

export default BaseReport;
