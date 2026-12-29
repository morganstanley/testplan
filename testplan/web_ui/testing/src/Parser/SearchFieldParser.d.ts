/** Types of the parser that PEG.js generates. */
export type SearchTerm =
  | { type: "free-text"; search: string }
  | { type: "regexp"; search: string | string[] }
  | { type: "test" | "suite" | "case" | "tag"; search: string[] }
  | { type: "OR"; search: SearchTerm[] };

declare const SearchFieldParser: { parse: (text: string) => SearchTerm[] };

export default SearchFieldParser;
