import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, useLocation } from "react-router-dom";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import _ from "lodash";

import BatchReport from "../BatchReport";
import { visibleText } from "../../Common/testUtils";
import {
  TESTPLAN_REPORT,
  SIMPLE_PASSED_REPORT,
  SIMPLE_FAILED_REPORT,
  SIMPLE_ERROR_REPORT,
  ERROR_REPORT,
  MULTITEST_PARTS_REPORT,
} from "../../Common/sampleReports";

const renderBatchReport = (uid, selection = undefined) => {
  const initialPath = selection
    ? `/testplan/${uid}/${selection}`
    : `/testplan/${uid}`;

  const locationRef = { current: null };

  const LocationCapture = () => {
    locationRef.current = useLocation();
    return null;
  };

  const result = render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LocationCapture />
      <Route
        path="/testplan/:uid/:selection*"
        render={(routeProps) => <BatchReport {...routeProps} />}
      />
    </MemoryRouter>
  );

  return { ...result, location: locationRef };
};

let mock;

const mockReport = (uid, report) =>
  mock.onGet(`/api/v1/reports/${uid}`).reply(200, report);

const requestedUrls = () => mock.history.get.map(({ url }) => url);

describe("BatchReport", () => {
  beforeEach(() => {
    mock = new MockAdapter(axios);
    mock.onGet("/api/v1/metadata/fix-spec/tags").reply(200, {});
    localStorage.clear();
  });

  afterEach(() => {
    mock.restore();
  });

  it("renders without crashing", () => {
    renderBatchReport();
  });

  it("renders loading message when fetching report", () => {
    renderBatchReport();
    expect(screen.getByText("Fetching Testplan report...")).toBeInTheDocument();
  });

  it("loads a passed simple report", async () => {
    const uid = SIMPLE_PASSED_REPORT.uid;

    mockReport(uid, SIMPLE_PASSED_REPORT);
    const { location, container } = renderBatchReport(uid);

    await waitFor(() => {
      expect(screen.getByText(SIMPLE_PASSED_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(`/testplan/${uid}`);
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("loads a failed simple report and navigates to first failure", async () => {
    const uid = SIMPLE_FAILED_REPORT.uid;
    const primaryMt = SIMPLE_FAILED_REPORT.entries[0];
    const primaryMtAlphaSuite = primaryMt.entries[0];
    const failingCase = primaryMtAlphaSuite.entries[0];
    const primaryMtAssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${primaryMt.uid}`;
    // stub the assertion call since we will navigate to the failed testcase
    mock
      .onGet(primaryMtAssertionsUrl)
      .reply(200, { [primaryMt.entries[0].entries[0].uid]: [] });

    mockReport(uid, SIMPLE_FAILED_REPORT);
    const { location, container } = renderBatchReport(uid);

    await waitFor(() => {
      expect(screen.getByText(SIMPLE_FAILED_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(
      `/testplan/${uid}/${primaryMt.uid}/${primaryMtAlphaSuite.uid}/${failingCase.uid}`
    );
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("loads a more complex report", async () => {
    const uid = TESTPLAN_REPORT.uid;
    const primaryMt = TESTPLAN_REPORT.entries[0];
    const primaryMtAlphaSuite = primaryMt.entries[0];
    const failingCase = primaryMtAlphaSuite.entries[1];
    const primaryMtAssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${primaryMt.uid}`;
    // stub the assertion call since we will navigate to the failed testcase
    mock
      .onGet(primaryMtAssertionsUrl)
      .reply(200, { [primaryMt.entries[0].entries[0].uid]: [] });

    mockReport(uid, TESTPLAN_REPORT);
    const { location, container } = renderBatchReport(uid);

    await waitFor(() => {
      expect(screen.getByText(TESTPLAN_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(
      `/testplan/${uid}/${primaryMt.uid}/${primaryMtAlphaSuite.uid}/${failingCase.uid}`
    );
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("loads a more complex error report", async () => {
    const uid = ERROR_REPORT.uid;
    const secondaryMt = ERROR_REPORT.entries[1];
    const secondaryMtGammaSuite = secondaryMt.entries[0];
    const secondaryMtAssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${secondaryMt.uid}`;
    // stub the assertion call since we will navigate to the failed testcase
    mock.onGet(secondaryMtAssertionsUrl).reply(200, {});

    mockReport(uid, ERROR_REPORT);
    const { location, container } = renderBatchReport(uid);

    await waitFor(() => {
      expect(screen.getByText(ERROR_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(
      `/testplan/${uid}/${secondaryMt.uid}/${secondaryMtGammaSuite.uid}`
    );
    expect(visibleText(container)).toMatchSnapshot();
  });

  it.each([
    ["Multitest", "21739167-b30f-4c13-a315-ef6ae52fd1f7"],
    [
      "Testsuite",
      "21739167-b30f-4c13-a315-ef6ae52fd1f7/cb144b10-bdb0-44d3-9170-d8016dd19ee7",
    ],
    [
      "Testcase",
      "21739167-b30f-4c13-a315-ef6ae52fd1f7/cb144b10-bdb0-44d3-9170-d8016dd19ee7/736706ef-ba65-475d-96c5-f2855f431028",
    ],
  ])("loads a report with selection at %s level", async (level, selection) => {
    const uid = TESTPLAN_REPORT.uid;
    const primaryMt = TESTPLAN_REPORT.entries[0];
    const primaryMtAssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${primaryMt.uid}`;
    mock
      .onGet(primaryMtAssertionsUrl)
      .reply(200, { [primaryMt.entries[0].entries[0].uid]: [] });

    mockReport(uid, TESTPLAN_REPORT);
    const { location, container } = renderBatchReport(uid, selection);

    await waitFor(() => {
      expect(screen.getByText(TESTPLAN_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(`/testplan/${uid}/${selection}`);
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("loads a report with selection at Testcase level and UTC Time Information enabled", async () => {
    const uid = TESTPLAN_REPORT.uid;
    const primaryMt = TESTPLAN_REPORT.entries[0];
    const selection = `${primaryMt.uid}/${primaryMt.entries[0].uid}/${primaryMt.entries[0].entries[0].uid}`;
    const primaryMtAssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${primaryMt.uid}`;
    mock
      .onGet(primaryMtAssertionsUrl)
      .reply(200, { [primaryMt.entries[0].entries[0].uid]: [] });

    localStorage.setItem("displayTimeInfo", JSON.stringify(true));
    localStorage.setItem("UTCTimeInfo", JSON.stringify(true));

    mockReport(uid, TESTPLAN_REPORT);
    const { location, container } = renderBatchReport(uid, selection);

    await waitFor(() => {
      expect(screen.getByText(TESTPLAN_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(`/testplan/${uid}/${selection}`);
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("loads a report with selection at Testcase level and Time Information enabled", async () => {
    const uid = TESTPLAN_REPORT.uid;
    const primaryMt = TESTPLAN_REPORT.entries[0];
    const selection = `${primaryMt.uid}/${primaryMt.entries[0].uid}/${primaryMt.entries[0].entries[0].uid}`;
    const primaryMtAssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${primaryMt.uid}`;
    mock
      .onGet(primaryMtAssertionsUrl)
      .reply(200, { [primaryMt.entries[0].entries[0].uid]: [] });

    localStorage.setItem("displayTimeInfo", JSON.stringify(true));

    mockReport(uid, TESTPLAN_REPORT);
    const { location, container } = renderBatchReport(uid, selection);

    await waitFor(() => {
      expect(screen.getByText(TESTPLAN_REPORT.name)).toBeInTheDocument();
    });

    expect(location.current.pathname).toBe(`/testplan/${uid}/${selection}`);
    expect(visibleText(container)).toMatchSnapshot();
  });

  it("renders an error message when Testplan report cannot be found.", async () => {
    mock.onGet("/api/v1/reports/123").reply(404);
    renderBatchReport("123");

    await waitFor(() => {
      expect(
        screen.getByText("Error: Request failed with status code 404")
      ).toBeInTheDocument();
    });
  });

  it("renders the correct HTML structure when report with errors loaded", async () => {
    const uid = SIMPLE_ERROR_REPORT.uid;

    mockReport(uid, SIMPLE_ERROR_REPORT);
    const { container } = renderBatchReport(uid);

    await waitFor(() => {
      expect(screen.getByText(/ZeroDivisionError/)).toBeInTheDocument();
    });

    expect(visibleText(container)).toMatchSnapshot();
  });

  describe("Merge multitest", () => {
    it("merges multitest parts when clicking merge button", async () => {
      const uid = MULTITEST_PARTS_REPORT.uid;

      mockReport(uid, MULTITEST_PARTS_REPORT);
      const { container } = renderBatchReport(uid);

      await waitFor(() => {
        expect(screen.getByText("Please select an entry.")).toBeInTheDocument();
        expect(
          screen.getByText("SplitMultiTest - part(0/2)")
        ).toBeInTheDocument();
        expect(
          screen.getByText("SplitMultiTest - part(1/2)")
        ).toBeInTheDocument();
      });

      const mt_part0_text = screen.getByText("SplitMultiTest - part(0/2)");
      const mt_part0_treeItem = mt_part0_text.closest(".MuiTreeItem-root");
      const mt_part0_expandIcon = mt_part0_treeItem.querySelector(
        ".MuiTreeItem-iconContainer"
      );
      fireEvent.click(mt_part0_expandIcon);
      const suite1_text = screen.getByText("Suite1");
      const suite1_treeItem = suite1_text.closest(".MuiTreeItem-root");
      const suite1_expandIcon = suite1_treeItem.querySelector(
        ".MuiTreeItem-iconContainer"
      );
      fireEvent.click(suite1_expandIcon);

      // Should only see case 2
      expect(screen.queryByText("case1")).not.toBeInTheDocument();
      expect(screen.getByText("case2")).toBeInTheDocument();
      expect(screen.queryByText("case3")).not.toBeInTheDocument();
      expect(visibleText(container)).toMatchSnapshot("before merge");

      const mergeButton = screen.getByText("Merge multitest parts");
      fireEvent.click(mergeButton);

      await waitFor(() => {
        expect(screen.getByText("SplitMultiTest [Merged]")).toBeInTheDocument();
        expect(
          screen.queryByText("SplitMultiTest - part(0/2)")
        ).not.toBeInTheDocument();
        expect(
          screen.queryByText("SplitMultiTest - part(1/2)")
        ).not.toBeInTheDocument();
      });

      // Expand the merged multitest to see suites
      const merged_mt_text = screen.getByText("SplitMultiTest [Merged]");
      const merged_mt_treeItem = merged_mt_text.closest(".MuiTreeItem-root");
      const merged_mt_expandIcon = merged_mt_treeItem.querySelector(
        ".MuiTreeItem-iconContainer"
      );
      fireEvent.click(merged_mt_expandIcon);
      const merged_suite1_text = screen.getByText("Suite1");
      const merged_suite1_treeItem =
        merged_suite1_text.closest(".MuiTreeItem-root");
      const merged_suite1_expandIcon = merged_suite1_treeItem.querySelector(
        ".MuiTreeItem-iconContainer"
      );
      fireEvent.click(merged_suite1_expandIcon);

      // Can see case 1 - 3 in order in the snapshot
      expect(screen.getByText("case1")).toBeInTheDocument();
      expect(screen.getByText("case2")).toBeInTheDocument();
      expect(screen.getByText("case3")).toBeInTheDocument();
      expect(visibleText(container)).toMatchSnapshot("after merge");
    });

    it("toggles merge off when clicking button again", async () => {
      const uid = MULTITEST_PARTS_REPORT.uid;

      mockReport(uid, MULTITEST_PARTS_REPORT);
      renderBatchReport(uid);

      await waitFor(() => {
        expect(screen.getByText("Please select an entry.")).toBeInTheDocument();
      });

      const mergeButton = screen.getByText("Merge multitest parts");
      fireEvent.click(mergeButton);

      await waitFor(() => {
        expect(screen.getByText("SplitMultiTest [Merged]")).toBeInTheDocument();
      });

      fireEvent.click(mergeButton);

      await waitFor(() => {
        expect(
          screen.getByText("SplitMultiTest - part(0/2)")
        ).toBeInTheDocument();
        expect(
          screen.getByText("SplitMultiTest - part(1/2)")
        ).toBeInTheDocument();
        expect(
          screen.queryByText(/^SplitMultiTest [Merged]$/)
        ).not.toBeInTheDocument();
      });
    });

    it("navigates to correct testcase and fetches correct assertions file after merge", async () => {
      const uid = MULTITEST_PARTS_REPORT.uid;
      const part0 = MULTITEST_PARTS_REPORT.entries[0];
      const part1 = MULTITEST_PARTS_REPORT.entries[1];

      const part1AssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${part1.uid}`;
      const part0AssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${part0.uid}`;
      mock
        .onGet(part1AssertionsUrl)
        .reply(200, { [part1.entries[0].entries[0].uid]: [] });
      mock
        .onGet(part0AssertionsUrl)
        .reply(200, { [part0.entries[1].entries[0].uid]: [] });

      mockReport(uid, MULTITEST_PARTS_REPORT);
      const { location } = renderBatchReport(uid);

      await waitFor(() => {
        expect(screen.getByText("Please select an entry.")).toBeInTheDocument();
      });

      const mergeButton = screen.getByText("Merge multitest parts");
      fireEvent.click(mergeButton);

      await waitFor(() => {
        expect(screen.getByText("SplitMultiTest [Merged]")).toBeInTheDocument();
      });

      const merged_mt_text = screen.getByText("SplitMultiTest [Merged]");
      const merged_mt_treeItem = merged_mt_text.closest(".MuiTreeItem-root");
      const merged_mt_expandIcon = merged_mt_treeItem.querySelector(
        ".MuiTreeItem-iconContainer"
      );
      fireEvent.click(merged_mt_expandIcon);
      const suite1_text = screen.getByText("Suite1");
      const suite1_treeItem = suite1_text.closest(".MuiTreeItem-root");
      const suite1_expandIcon = suite1_treeItem.querySelector(
        ".MuiTreeItem-iconContainer"
      );
      fireEvent.click(suite1_expandIcon);
      const case1_text = screen.getByText("case1");
      fireEvent.click(case1_text);

      await waitFor(() => {
        expect(
          screen.queryByText("Please select an entry.")
        ).not.toBeInTheDocument();
      });

      // header + sidebar(treeview)
      expect(screen.getAllByText("case1")).toHaveLength(2);

      // Verify the full URL path for case1 (from part1)
      const part1Suite1 = part1.entries[0];
      const part1Suite1Case1 = part1Suite1.entries[0];
      const part1Suite1Case1ExpectedPath = `/testplan/${uid}/${part1.uid}/${part1Suite1.uid}/${part1Suite1Case1.uid}`;
      await waitFor(() => {
        expect(location.current.pathname).toBe(part1Suite1Case1ExpectedPath);
        // Verify assertions were fetched from part1's assertions file
        expect(requestedUrls()).toContain(part1AssertionsUrl);
      });

      // Click case2 (from part0)
      const case2_text = screen.getByText("case2");
      fireEvent.click(case2_text);

      // Verify the full URL path for case2 (from part0)
      const part0Suite1 = part0.entries[1];
      const part0Suite1Case2 = part0Suite1.entries[0];
      const part0Suite1Case2ExpectedPath = `/testplan/${uid}/${part0.uid}/${part0Suite1.uid}/${part0Suite1Case2.uid}`;
      await waitFor(() => {
        expect(location.current.pathname).toBe(part0Suite1Case2ExpectedPath);
        // Verify assertions were fetched from part0's assertions file
        expect(requestedUrls()).toContain(part0AssertionsUrl);
      });
    });

    it("merges status and counter correctly when a testcase fails", async () => {
      const reportWithFailure = _.cloneDeep(MULTITEST_PARTS_REPORT);
      const part1 = reportWithFailure.entries[1];
      const part1Suite1 = part1.entries[0];
      const part1Case1 = part1Suite1.entries[0];
      part1Case1.status = "failed";
      part1Case1.counter = { passed: 0, failed: 1, error: 0, total: 1 };
      part1Suite1.status = "failed";
      part1Suite1.counter = { passed: 1, failed: 1, error: 0, total: 2 };
      part1.status = "failed";
      part1.counter = { passed: 1, failed: 1, error: 0, total: 2 };
      reportWithFailure.status = "failed";
      reportWithFailure.counter = { passed: 3, failed: 1, error: 0, total: 4 };
      const uid = reportWithFailure.uid;

      const part1AssertionsUrl = `/api/v1/reports/${uid}/attachments/assertions_${part1.uid}`;
      // stub the assertion call since we will navigate to the failed testcase
      mock
        .onGet(part1AssertionsUrl)
        .reply(200, { [part1.entries[0].entries[0].uid]: [] });

      mockReport(uid, reportWithFailure);
      renderBatchReport(uid);

      await screen.findByText("SplitMultiTest - part(0/2)");
      const mergeButton = screen.getByText("Merge multitest parts");
      fireEvent.click(mergeButton);

      // Verify the merged multitest shows failed status
      const mergedMtText = await screen.findByTitle(
        "SplitMultiTest [Merged] - failed"
      );
      expect(mergedMtText).toBeInTheDocument();

      // Check the counter display shows correct merged values (3 passed / 1 failed)
      // Navigate from the merged multitest element to its parent label, then find the counter
      const mergedMtLabel = mergedMtText.closest(".MuiTreeItem-label");
      const counterSpan = mergedMtLabel.querySelector(
        '[title="passed/unstable/failed testcases"]'
      );
      const passedCount = counterSpan.querySelector('[class*="passed"]');
      const failedCount = counterSpan.querySelector('[class*="failed"]');

      expect(passedCount).toHaveTextContent("3");
      expect(failedCount).toHaveTextContent("1");
    });
  });
});
