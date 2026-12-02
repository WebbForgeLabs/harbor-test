import type { ReactNode } from "react"

export function Sheet(props: { title: string; lede: string; children: ReactNode }) {
  return (
    <section className="sheet">
      <h1>{props.title}</h1>
      <p>{props.lede}</p>
      {props.children}
    </section>
  )
}

export function DataTable(props: { columns: string[]; rows: string[][] }) {
  if (props.rows.length === 0) {
    return null
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {props.columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row) => (
            <tr key={row.join("|")}>
              {row.map((cell, index) => (
                <td key={`${row[0]}-${index}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
