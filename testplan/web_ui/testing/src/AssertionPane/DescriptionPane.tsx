import React from "react";

const DescriptionPane = (props: { descriptionEntries: string[] }) => {
  let description = null;
  if (props.descriptionEntries && props.descriptionEntries.length !== 0) {
    description = props.descriptionEntries.map((element, index) => {
      return (
        <div key={"descriptionDiv" + index}>
          <pre key={"descriptionPre" + index}>{element}</pre>
        </div>
      );
    });
  }

  return <div className="description">{description}</div>;
};

export default DescriptionPane;
