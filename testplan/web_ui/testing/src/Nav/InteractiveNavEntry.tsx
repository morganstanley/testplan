import React, { useState, useEffect, type MouseEvent } from "react";
import { Badge } from "reactstrap";
import { css } from "aphrodite";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlay,
  faRedo,
  faHourglass,
  faToggleOff,
  faToggleOn,
  faFastBackward,
} from "@fortawesome/free-solid-svg-icons";
import { useAtom, useAtomValue } from "jotai";

import {
  CATEGORY_ICONS,
  STATUS_CATEGORY,
  ENV_STATUSES,
  NAV_ENTRY_TOOLTIPS,
} from "../Common/defaults";
import { navStyles } from "../Common/Styles";
import type { EnvStatus, NavAction, RuntimeStatus } from "../Common/types";
import type { NavEntryProps } from "./NavEntry";
import { generateNavTimeInfo, GetStatusIcon } from "./navUtils";
import { pendingEnvRequestAtom } from "../Common/context";
import type { PendingEnvRequest } from "../Common/context";
import { showStatusIconsPreference } from "../UserSettings/UserSettings";

type RunHandler = (event: MouseEvent, action: RuntimeStatus) => void;

type EnvHandler = (event: MouseEvent, action: "start" | "stop") => void;

interface InteractiveNavEntryProps extends NavEntryProps {
  runtime_status?: RuntimeStatus | null;
  envStatus?: EnvStatus | null;
  handleClick: RunHandler;
  envCtrlCallback: EnvHandler;
  /** Setup or teardown entry, cannot be run */
  suiteRelated?: boolean;
  action?: NavAction;
}

/**
 * Display interactive NavEntry information:
 *   * name.
 *   * case count (passed/failed).
 *   * type (displayed in badge).
 *   * Interactive status icon
 *   * Environment status icon (if required)
 */
const InteractiveNavEntry = (props: InteractiveNavEntryProps) => {
  const [pendingEnvRequest, setPendingEnvRequest] = useAtom(
    pendingEnvRequestAtom
  );
  const badgeStyle = `${STATUS_CATEGORY[props.status]}Badge` as const;
  const statusIcon = getStatusIcon(
    props.runtime_status,
    props.envStatus,
    props.handleClick,
    props.suiteRelated,
    props.action,
    pendingEnvRequest
  );
  const envStatusIcon = getEnvStatusIcon(
    props.runtime_status,
    props.envStatus,
    props.envCtrlCallback,
    pendingEnvRequest,
    setPendingEnvRequest
  );
  const resetReportIcon = getResetReportIcon(
    props.runtime_status,
    props.envStatus,
    props.handleClick,
    props.type
  );

  const navTimeInfo = props.displayTime
    ? generateNavTimeInfo(
        props.setupTime,
        props.teardownTime,
        props.executionTime
      )
    : null;

  const statusIcon2 = useAtomValue(showStatusIconsPreference)
    ? GetStatusIcon(props.status)
    : null;

  return (
    <div
      className="d-flex justify-content-between align-items-center"
      style={{
        height: "1.5em",
        userSelect: "text",
      }}
    >
      <Badge
        className={css(navStyles.entryIcon, navStyles[badgeStyle])}
        title={props.type}
        pill
      >
        {props.type && CATEGORY_ICONS[props.type]}
      </Badge>
      <div
        className={css(
          navStyles.entryName,
          navStyles[STATUS_CATEGORY[props.status]]
        )}
        title={props.description || props.name}
      >
        {statusIcon2}
        {props.name}
      </div>
      <div className={css(navStyles.entryIcons)}>
        <span
          className={css(
            navStyles.entryIcon,
            navStyles[STATUS_CATEGORY[props.status]],
            navStyles.navTime
          )}
        >
          {navTimeInfo}
        </span>
        <span
          className={css(navStyles.entryIcon)}
          title={NAV_ENTRY_TOOLTIPS.testcaseCounter}
        >
          <span className={css(navStyles.passed)}>{props.caseCountPassed}</span>
          /
          <span className={css(navStyles.unstable)}>
            {props.caseCountUnstable}
          </span>
          /
          <span className={css(navStyles.failed)}>{props.caseCountFailed}</span>
        </span>
        {resetReportIcon}
        {envStatusIcon}
        {statusIcon}
      </div>
    </div>
  );
};

/**
 * Returns the appropriate component to display for an interactive entry.
 *
 * * When the entry is ready to run, render a play button.
 *
 * * When the entry is being run, render a "loading" bar. The bar has no
 *   relation to actual test progress, it's just a visual indicator that
 *   something is being run.
 *
 * * When the entry has been run, render a replay button.
 *
 * * Special suite-related "testcase" entries, such as setup and teardown
 *   reports, cannot be directly run and are instead run automatically as
 *   required. So we do not render buttons to control them.
 */
const getStatusIcon = (
  entryStatus: RuntimeStatus | null | undefined,
  envStatus: EnvStatus | null | undefined,
  handleClick: RunHandler,
  suiteRelated: boolean | undefined,
  action: NavAction | undefined,
  pendingEnvRequest: PendingEnvRequest
) => {
  if (suiteRelated) {
    return null;
  }

  const disabled =
    envStatusChanging(envStatus) ||
    action === "prohibit" ||
    envStatusChanging(pendingEnvRequest);
  switch (entryStatus) {
    case "ready":
      return (
        <FontAwesomeIcon
          className={
            disabled
              ? css(navStyles.inactiveEntryButton)
              : css(navStyles.entryButton)
          }
          icon={faPlay}
          title="Run tests"
          onClick={
            disabled ? ignoreClickEvent : (e) => handleClick(e, "running")
          }
        />
      );

    case "waiting":
      return (
        <FontAwesomeIcon
          className={css(navStyles.inactiveEntryButton)}
          icon={faHourglass}
          title="Waiting..."
          spin
          onClick={ignoreClickEvent}
        />
      );

    case "resetting":
      return (
        <FontAwesomeIcon
          className={css(navStyles.inactiveEntryButton)}
          icon={faRedo}
          title="Resetting..."
          spin
          onClick={ignoreClickEvent}
        />
      );

    case "running":
      return (
        <FontAwesomeIcon
          className={css(navStyles.inactiveEntryButton)}
          icon={faRedo}
          title="Running..."
          spin
          onClick={ignoreClickEvent}
        />
      );

    case "finished":
      return (
        <FontAwesomeIcon
          className={
            disabled
              ? css(navStyles.inactiveEntryButton)
              : css(navStyles.entryButton)
          }
          icon={faRedo}
          title="Run tests"
          onClick={
            disabled ? ignoreClickEvent : (e) => handleClick(e, "running")
          }
        />
      );

    case "not_run":
      return (
        <FontAwesomeIcon
          className={
            disabled
              ? css(navStyles.inactiveEntryButton)
              : css(navStyles.entryButton)
          }
          icon={faRedo}
          title="Run tests"
          onClick={
            disabled ? ignoreClickEvent : (e) => handleClick(e, "running")
          }
        />
      );

    default:
      throw new Error("Unexpected status: " + entryStatus);
  }
};

/**
 * Pulsing icon for a changing environment.
 */
function StartingStoppingIcon({ starting }: { starting: boolean }) {
  const [isPulsating, setIsPulsating] = useState(!starting);

  useEffect(() => {
    const interval = setInterval(() => {
      setIsPulsating((prevState) => !prevState);
    }, 500);

    return () => {
      clearInterval(interval);
    };
  }, []);

  return (
    <FontAwesomeIcon
      className={css(
        navStyles.inactiveEntryButton,
        navStyles.environmentToggle,
        navStyles.busyEnvironmentToggle
      )}
      icon={starting ? faToggleOn : faToggleOff}
      title={starting ? "Environment starting..." : "Environment stopping..."}
      onClick={ignoreClickEvent}
      opacity={isPulsating ? 0.5 : 1}
    />
  );
}

/**
 * Returns the environment control component for entries that own an
 * environment. Returns null for entries that do not have an environment.
 */
const getEnvStatusIcon = (
  entryStatus: RuntimeStatus | null | undefined,
  envStatus: EnvStatus | null | undefined,
  envCtrlCallback: EnvHandler,
  pendingEnvRequest: PendingEnvRequest,
  setPendingEnvRequest: (request: PendingEnvRequest) => void
) => {
  let disabled =
    testInProgress(entryStatus) || envStatusChanging(pendingEnvRequest);
  switch (envStatus) {
    case ENV_STATUSES.stopped:
      if (pendingEnvRequest === ENV_STATUSES.stopping) {
        setPendingEnvRequest("");
      }
      return (
        <FontAwesomeIcon
          className={
            disabled
              ? css(navStyles.inactiveEntryButton, navStyles.environmentToggle)
              : css(navStyles.entryButton, navStyles.environmentToggle)
          }
          icon={faToggleOff}
          title={disabled ? "Pending action" : "Start environment"}
          onClick={
            disabled
              ? ignoreClickEvent
              : (e) => {
                  setPendingEnvRequest(ENV_STATUSES.starting);
                  envCtrlCallback(e, "start");
                }
          }
        />
      );

    case ENV_STATUSES.stopping:
      if (pendingEnvRequest === ENV_STATUSES.stopping) {
        setPendingEnvRequest("");
      }
      return <StartingStoppingIcon starting={false} />;

    case ENV_STATUSES.started:
      // Sometimes the transition is so fast, that it doesn't enter the
      // temporary state and stucks in pending, hence checking here as well.
      if (pendingEnvRequest === ENV_STATUSES.starting) {
        setPendingEnvRequest("");
      }
      return (
        <FontAwesomeIcon
          className={
            disabled
              ? css(navStyles.inactiveEntryButton, navStyles.environmentToggle)
              : css(navStyles.entryButton, navStyles.environmentToggle)
          }
          icon={faToggleOn}
          title={disabled ? "Pending action" : "Stop environment"}
          onClick={
            disabled
              ? ignoreClickEvent
              : (e) => {
                  setPendingEnvRequest(ENV_STATUSES.stopping);
                  envCtrlCallback(e, "stop");
                }
          }
        />
      );

    case ENV_STATUSES.starting:
      if (pendingEnvRequest === ENV_STATUSES.starting) {
        setPendingEnvRequest("");
      }
      return <StartingStoppingIcon starting={true} />;

    default:
      return null;
  }
};

/*
 * Returns the report reset component for entries that represent test
 * instance. Returns null for suite entries and case entries.
 */
const getResetReportIcon = (
  entryStatus: RuntimeStatus | null | undefined,
  envStatus: EnvStatus | null | undefined,
  handleClick: RunHandler,
  entryType?: string
) => {
  if (isTestInstance(entryType)) {
    const disabled =
      envStatusChanging(envStatus) || testInProgress(entryStatus);
    return (
      <FontAwesomeIcon
        className={
          disabled
            ? css(navStyles.inactiveEntryButton)
            : css(navStyles.entryButton)
        }
        icon={faFastBackward}
        title="Reset MultiTest environment and report"
        onClick={
          disabled ? ignoreClickEvent : (e) => handleClick(e, "resetting")
        }
      />
    );
  } else {
    return null;
  }
};

/**
 * Is entry the same level as a Multitest entry.
 */
const isTestInstance = (entryType?: string) => {
  return (
    entryType === "multitest" ||
    entryType === "unittest" ||
    entryType === "gtest" ||
    entryType === "cppunit" ||
    entryType === "boost-test" ||
    entryType === "hobbestest" ||
    entryType === "pytest" ||
    entryType === "pyunit" ||
    entryType === "qunit" ||
    entryType === "junit"
  );
};

/**
 * Is environment in the process of starting or stopping.
 */
const envStatusChanging = (envStatus?: PendingEnvRequest | null) => {
  return (
    envStatus === ENV_STATUSES.starting || envStatus === ENV_STATUSES.stopping
  );
};

/**
 * Is test already working and the client needs to wait for the result.
 */
const testInProgress = (entryStatus?: RuntimeStatus | null) => {
  return (
    entryStatus === "running" ||
    entryStatus === "resetting" ||
    entryStatus === "waiting"
  );
};

/**
 * Button on interactive Nav entry is disabled and no response to clicking.
 */
const ignoreClickEvent = (e: MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

export default InteractiveNavEntry;
