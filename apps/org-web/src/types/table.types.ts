import type { ReactNode } from "react";

export type SortDirection = "ascending" | "descending";

export interface TableSort {
  readonly columnId: string;
  readonly direction: SortDirection;
}

export interface TableColumn<Row> {
  readonly id: string;
  readonly header: string;
  readonly render: (row: Row) => ReactNode;
  /** What the column sorts by. Columns without it cannot be sorted. */
  readonly sortValue?: (row: Row) => string | number;
  readonly align?: "end";
}

export interface TableView {
  readonly query: string;
  readonly sort: TableSort | null;
  readonly page: number;
}

export interface TablePage<Row> {
  readonly rows: readonly Row[];
  /** Rows left after searching, across every page. */
  readonly matching: number;
  readonly page: number;
  readonly pageCount: number;
}

export interface DataTableProps<Row> {
  readonly label: string;
  readonly rows: readonly Row[];
  readonly rowKey: (row: Row) => string;
  readonly columns: readonly TableColumn<Row>[];
  /** Text a search looks through; leave out for tables too small to search. */
  readonly searchText?: (row: Row) => string;
  readonly searchLabel?: string;
  readonly defaultSort: TableSort;
  readonly filters?: ReactNode;
  readonly empty: ReactNode;
  /** The last column holds row actions; its header is for assistive technology only. */
  readonly actions?: (row: Row) => ReactNode;
}
