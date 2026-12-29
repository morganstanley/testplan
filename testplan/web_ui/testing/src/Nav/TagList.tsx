import React, { Component } from "react";
import { Badge } from "reactstrap";
import { StyleSheet, css } from "aphrodite";
import { NAV_DEFAULT_COLOR } from "../Common/defaults";
import type { Tags } from "../Common/types";

class TagList extends Component<{ entryName: string; tags: Tags }> {
  render() {
    const { simple = [], ...tags } = this.props.tags;

    const labels = simple.map((tag) => (
      <Badge
        key={this.props.entryName + tag}
        className={css(styles.tags)}
        color="primary"
      >
        {tag}
      </Badge>
    ));

    for (let tagKey in tags) {
      for (let tagValue of tags[tagKey]) {
        labels.push(
          <Badge
            key={this.props.entryName + tagKey + tagValue}
            className={css(styles.tags)}
            color="primary"
          >
            {tagKey}={tagValue}
          </Badge>
        );
      }
    }

    return <div className="tagList">{labels}</div>;
  }
}

const styles = StyleSheet.create({
  tags: {
    "margin-right": ".4em",
    "background-color": NAV_DEFAULT_COLOR,
  },
});

export default TagList;
