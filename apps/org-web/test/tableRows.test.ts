import { describe, expect, it } from "vitest";
import { nextSort, TABLE_PAGE_SIZE, tablePage } from "@/logic/tableRows";
import type { TableColumn } from "@/types/table.types";

interface Row { readonly name: string; readonly count: number }
const columns: readonly TableColumn<Row>[] = [
  { id: "name", header: "Name", render: (row) => row.name, sortValue: (row) => row.name },
  { id: "count", header: "Count", render: (row) => row.count, sortValue: (row) => row.count }
];
const rows: readonly Row[] = [{ name: "bea Stone", count: 10 }, { name: "Ann Reed", count: 9 }, { name: "Cal Stone", count: 100 }];
const names = (view: Parameters<typeof tablePage<Row>>[2]) => tablePage(rows, columns, view, (row) => row.name).rows.map((row) => row.name);

describe("table rows", () => {
  it("sorts text without case and numbers by size", () => {
    expect(names({ query: "", sort: { columnId: "name", direction: "ascending" }, page: 0 })).toEqual(["Ann Reed", "bea Stone", "Cal Stone"]);
    expect(names({ query: "", sort: { columnId: "count", direction: "descending" }, page: 0 })).toEqual(["Cal Stone", "bea Stone", "Ann Reed"]);
  });

  it("finds rows containing every word", () => {
    expect(names({ query: " stone BEA", sort: null, page: 0 })).toEqual(["bea Stone"]);
    expect(names({ query: "nobody", sort: null, page: 0 })).toEqual([]);
  });

  it("falls back to the last page when rows disappear", () => {
    const many = Array.from({ length: TABLE_PAGE_SIZE + 1 }, (_, count) => ({ name: `n${count}`, count }));
    const page = tablePage(many, columns, { query: "", sort: null, page: 5 });
    expect([page.page, page.pageCount, page.rows.length]).toEqual([1, 2, 1]);
  });

  it("reverses only when the same column is chosen again", () => {
    const first = nextSort(null, "name");
    expect(first.direction).toBe("ascending");
    expect(nextSort(first, "name").direction).toBe("descending");
    expect(nextSort(first, "count")).toEqual({ columnId: "count", direction: "ascending" });
  });
});
