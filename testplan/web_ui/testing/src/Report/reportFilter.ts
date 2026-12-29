import _ from "lodash";
import type { ReportEntry } from "../Common/types";
import type { SearchTerm } from "../Parser/SearchFieldParser";
import { isReportLeaf } from "./reportUtils";

export interface NavFilter {
  text: string | null;
  filters: SearchTerm[] | null;
}

const name_filter = (level: string, entry: ReportEntry, filter: string[]) => {
  // TODO: use a more structured form for name_type_index
  const names = _(entry.name_type_index)
    .filter((name) => name.endsWith(`|${level}`))
    .map((name) => name.split("|")[0])
    .invokeMap(String.prototype.toLowerCase)
    .value();
  return _(names).some((name) =>
    _(filter).every((search_name) => name.includes(search_name.toLowerCase()))
  );
};

const tag_filter = (entry: ReportEntry, filter: string[]) => {
  //flatten the string: list map to the form the search is coming
  const tags = _(entry.tags_index)
    .flatMap((tags, name) =>
      tags.map((tag) => (name === "simple" ? tag : `${name}=${tag}`))
    )
    .invokeMap(String.prototype.toLowerCase)
    .value();
  return _(filter).every((tag) => tags.includes(tag.toLowerCase()));
};

const regexp_filter = (entry: ReportEntry, filter: string | string[]) => {
  if (filter === "") {
    return true;
  }

  const regexp = new RegExp(String(filter));

  const names = _.map(
    entry.name_type_index,
    (name_type) => name_type.split("|")[0]
  );

  return names.some((name) => regexp.test(name));
};

const free_text_filter = (entry: ReportEntry, filter: string) => {
  if (filter === "") return true;

  const names = _(entry.name_type_index)
    .map((name_type) => name_type.split("|")[0])
    .invokeMap(String.prototype.toLowerCase)
    .value();

  const tags = _(entry.tags_index)
    .flatMapDeep((value, key) =>
      key === "simple"
        ? value
        : [
            key,
            value,
            _(value)
              .map((v) => `${key}=${v}`)
              .value(),
          ]
    )
    .invokeMap(String.prototype.toLowerCase)
    .uniq()
    .value();

  // we search for words from free text search
  // word separated by space or ','
  // tags/tag names must match fully
  // name is enough to contain the word
  return _(filter)
    .words(/[^, ]+/g)
    .invokeMap(String.prototype.toLowerCase)
    .map(
      (word) =>
        _(names)
          .map((name) => name.includes(word))
          .some() || tags.includes(word)
    )
    .some();
};

const or_filter = (entry: ReportEntry, filters: SearchTerm[]) => {
  return _(filters).some((filter) => processFilter(entry, filter));
};

const processFilter = (entry: ReportEntry, filter: SearchTerm): boolean => {
  switch (filter.type) {
    case "free-text":
      return free_text_filter(entry, filter.search);
    case "regexp":
      return regexp_filter(entry, filter.search);
    case "tag":
      return tag_filter(entry, filter.search);
    case "test":
      return name_filter("multitest", entry, filter.search);
    case "suite":
      return name_filter("testsuite", entry, filter.search);
    case "case":
      return name_filter("testcase", entry, filter.search);
    case "OR":
      return or_filter(entry, filter.search);
    default:
      return true;
  }
};

const filterEntries = <T extends ReportEntry>(
  entries: T[],
  filters: SearchTerm[]
): T[] => {
  return (
    _(entries)
      .filter((entry) =>
        _(filters).every((filter) => processFilter(entry, filter))
      )
      .map((entry) => ({
        ...entry,
        entries: isReportLeaf(entry)
          ? entry.entries
          : filterEntries(entry.entries, filters),
      }))
      /**
       * i suppose this won't be rigidly defined,
       * but as long as we get something left to display,
       * we display it
       */
      .filter(
        (entry) =>
          isReportLeaf(entry) ||
          entry.entries.length > 0 ||
          !_.isEmpty(entry.logs)
      )
      .value()
  );
};

export { filterEntries };
