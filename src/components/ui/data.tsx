import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './primitives'

export interface Column<Row> {
  id: string
  heading: string
  render: (row: Row) => ReactNode
}

export function DataTable<Row>({ caption, rows, columns, rowKey, emptyMessage = 'No records found.' }: {
  caption: string
  rows: Row[]
  columns: Column<Row>[]
  rowKey: (row: Row) => string
  emptyMessage?: string
}) {
  return <div className="overflow-x-auto rounded-xl border border-border bg-card" tabIndex={0} role="region" aria-label={caption}>
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="bg-muted"><tr>{columns.map(column => <th key={column.id} scope="col" className="px-4 py-3">{column.heading}</th>)}</tr></thead>
      <tbody className="divide-y divide-border">
        {rows.map(row => <tr key={rowKey(row)}>{columns.map(column => <td key={column.id} className="px-4 py-3">{column.render(row)}</td>)}</tr>)}
        {rows.length === 0 && <tr><td colSpan={Math.max(1, columns.length)} className="p-6 text-center text-muted-foreground">{emptyMessage}</td></tr>}
      </tbody>
    </table>
  </div>
}

export function Pagination({ page, pageCount, onPageChange }: {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
}) {
  if (pageCount <= 1) return null
  return <nav aria-label="Pagination" className="flex flex-wrap items-center gap-3">
    <Button variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={16} /> Previous</Button>
    <span aria-live="polite" className="text-sm">Page {page} of {pageCount}</span>
    <Button variant="outline" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>Next <ChevronRight size={16} /></Button>
  </nav>
}

export function Breadcrumb({ items }: { items: Array<{ label: string; to?: string }> }) {
  return <nav aria-label="Breadcrumb">
    <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      {items.map((item, index) => <li key={index} className="flex items-center gap-2">
        {index > 0 && <ChevronRight size={13} aria-hidden="true" />}
        {index === items.length - 1 ? <span aria-current="page" className="font-medium text-foreground">{item.label}</span>
          : item.to ? <Link to={item.to} className="hover:underline">{item.label}</Link> : <span>{item.label}</span>}
      </li>)}
    </ol>
  </nav>
}
