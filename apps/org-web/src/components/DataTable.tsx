import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useState } from "react";
import { nextSort, TABLE_PAGE_SIZE, tablePage } from "@/logic/tableRows";
import type { DataTableProps, TableView } from "@/types/table.types";
import { EmptyState } from "./EmptyState";

export function DataTable<Row>({ label, rows, rowKey, columns, searchText, searchLabel, defaultSort, filters, empty, actions }: DataTableProps<Row>) {
  const [view, setView] = useState<TableView>({ query: "", sort: defaultSort, page: 0 });
  const result = tablePage(rows, columns, view, searchText);
  const first = result.page * TABLE_PAGE_SIZE + 1;
  return (
    <div className="data-table">
      {(searchText || filters) && (
        <div className="table-tools">
          {searchText && (
            <label className="search">
              <Search size={15} aria-hidden="true" />
              <input type="search" aria-label={searchLabel ?? `Search ${label.toLowerCase()}`} placeholder={searchLabel ?? `Search ${label.toLowerCase()}`}
                value={view.query} onChange={(event) => setView((current) => ({ ...current, query: event.target.value, page: 0 }))} />
            </label>
          )}
          {filters}
        </div>
      )}
      <div className="table-frame">
        {rows.length === 0 ? empty : result.matching === 0 ? (
          <EmptyState title="No matches" description={`Nothing here matches “${view.query.trim()}”.`}
            action={<button type="button" className="button" onClick={() => setView((current) => ({ ...current, query: "" }))}>Clear search</button>} />
        ) : (
          <div className="table-scroll">
            <table aria-label={label}>
              <thead>
                <tr>
                  {columns.map((column) => {
                    const sorted = view.sort?.columnId === column.id ? view.sort.direction : undefined;
                    return (
                      <th key={column.id} scope="col" className={column.align} aria-sort={sorted}>
                        {column.sortValue
                          ? <button type="button" onClick={() => setView((current) => ({ ...current, sort: nextSort(current.sort, column.id), page: 0 }))}>
                              {column.header}
                              {sorted === "descending" ? <ArrowDown size={13} aria-hidden="true" /> : <ArrowUp size={13} aria-hidden="true" className={sorted ? undefined : "unsorted"} />}
                            </button>
                          : column.header}
                      </th>
                    );
                  })}
                  {actions && <th scope="col" className="row-actions"><span className="visually-hidden">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={rowKey(row)}>
                    {columns.map((column) => <td key={column.id} className={column.align}>{column.render(row)}</td>)}
                    {actions && <td className="row-actions">{actions(row)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {result.pageCount > 1 && (
        <nav className="pager" aria-label={`${label} pages`}>
          <span>{first} to {first + result.rows.length - 1} of {result.matching}</span>
          <button type="button" className="icon-button" aria-label="Previous page" disabled={result.page === 0}
            onClick={() => setView((current) => ({ ...current, page: result.page - 1 }))}><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" className="icon-button" aria-label="Next page" disabled={result.page === result.pageCount - 1}
            onClick={() => setView((current) => ({ ...current, page: result.page + 1 }))}><ChevronRight size={16} aria-hidden="true" /></button>
        </nav>
      )}
    </div>
  );
}
