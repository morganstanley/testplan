import React from "react";
import base64url from "base64url";

import InteractiveNavEntry from "./InteractiveNavEntry";
import NavEntry from "./NavEntry";
import {
  CreateNavButtons,
  GetNavColumn,
  computeUnstableCount,
  computeFailedCount,
} from "./navUtils";
import type { NavListProps } from "./navUtils";
import { CATEGORIES } from "../Common/defaults";
import { calcExecutionTime, calcElapsedTime } from "../Common/utils";

/**
 * Render a vertical list of all the currently selected entries children.
 */
const NavList = (props: NavListProps) => {
  let navButtons;
  if (props.interactive) {
    navButtons = CreateNavButtons(
      props,
      (entry) => (
        <InteractiveNavEntry
          key={entry.hash || entry.uid}
          name={entry.name}
          description={entry.description}
          status={entry.status}
          runtime_status={entry.runtime_status}
          envStatus={entry.env_status}
          type={entry.category}
          caseCountPassed={entry.counter?.passed}
          caseCountUnstable={computeUnstableCount(entry.counter)}
          caseCountFailed={computeFailedCount(entry.counter)}
          handleClick={(e, action) => props.handleClick?.(e, entry, action)}
          envCtrlCallback={(e, action) =>
            props.envCtrlCallback?.(e, entry, action)
          }
          suiteRelated={entry.category === CATEGORIES.synthesized}
          action={entry.action}
          executionTime={calcExecutionTime(entry)}
          setupTime={calcElapsedTime(entry.timer?.setup)}
          teardownTime={calcElapsedTime(entry.timer?.teardown)}
          displayTime={props.displayTime}
        />
      ),
      base64url
    );
  } else {
    navButtons = CreateNavButtons(props, (entry) => {
      return (
        <NavEntry
          key={entry.uid}
          name={entry.name}
          description={entry.description}
          status={entry.status}
          type={entry.category}
          caseCountPassed={entry.counter?.passed}
          caseCountUnstable={computeUnstableCount(entry.counter)}
          caseCountFailed={computeFailedCount(entry.counter)}
          executionTime={calcExecutionTime(entry)}
          setupTime={calcElapsedTime(entry.timer?.setup)}
          teardownTime={calcElapsedTime(entry.timer?.teardown)}
          displayTime={props.displayTime}
        />
      );
    });
  }

  return GetNavColumn(props, navButtons);
};

export default NavList;
