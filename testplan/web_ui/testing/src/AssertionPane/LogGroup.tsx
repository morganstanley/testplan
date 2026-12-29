import React from "react";
import { StyleSheet, css } from "aphrodite";
import { RED, ORANGE, BLACK, LOG_TYPE } from "../Common/defaults";
import type { ReportLog } from "../Common/types";

function getLogColor(logType: string) {
  switch (logType) {
    case LOG_TYPE.error:
      return css(styles.logERROR);
    case LOG_TYPE.warning:
      return css(styles.logWARNING);
    default:
      return css(styles.logDEFAULT);
  }
}

const LogGroup = (props: { logs?: ReportLog[] }) => {
  if (props.logs && props.logs.length !== 0) {
    const logInfos = props.logs.map((element) => {
      return (
        <div key={element.uid}>
          <pre className={getLogColor(element.levelname)}>
            {element.message}
          </pre>
        </div>
      );
    });
    return <div className="LogGroup">{logInfos}</div>;
  } else {
    return null;
  }
};

const styles = StyleSheet.create({
  logERROR: {
    color: RED,
  },
  logWARNING: {
    color: ORANGE,
  },
  logDEFAULT: {
    color: BLACK,
  },
});

export default LogGroup;
