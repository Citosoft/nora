import type { TableColumn, TablePage, TableSort, TableView } from "@/types/table.types";

export const TABLE_PAGE_SIZE = 25;

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const compare = (left: string | number, right: string | number): number =>
  typeof left === "number" && typeof right === "number" ? left - right : collator.compare(String(left), String(right));

/** Every word of the search must appear somewhere in the row. */
function matches(text: string, query: string): boolean {
  const lower = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => lower.includes(word));
}

/** Searches, sorts and pages rows. A page past the end (after a search or a removal) becomes the last one. */
export function tablePage<Row>(rows: readonly Row[], columns: readonly TableColumn<Row>[], view: TableView,
  searchText: (row: Row) => string = () => ""): TablePage<Row> {
  const found = view.query.trim() === "" ? [...rows] : rows.filter((row) => matches(searchText(row), view.query));
  const sortValue = columns.find((column) => column.id === view.sort?.columnId)?.sortValue;
  if (sortValue) {
    const sign = view.sort?.direction === "descending" ? -1 : 1;
    found.sort((left, right) => sign * compare(sortValue(left), sortValue(right)));
  }
  const pageCount = Math.max(1, Math.ceil(found.length / TABLE_PAGE_SIZE));
  const page = Math.min(view.page, pageCount - 1);
  return { rows: found.slice(page * TABLE_PAGE_SIZE, (page + 1) * TABLE_PAGE_SIZE), matching: found.length, page, pageCount };
}

export function nextSort(current: TableSort | null, columnId: string): TableSort {
  const reverse = current?.columnId === columnId && current.direction === "ascending";
  return { columnId, direction: reverse ? "descending" : "ascending" };
}
