import { accounts } from "./accounts"
import { Sheet, DataTable } from "@harbor/ui"

export default function Page() {
  return (
    <Sheet
      title="Accounts"
      lede="Companies on the target list, with a score from 0 to 100. 70 or higher counts as in market."
    >
      {accounts.length === 0 ? (
        <p className="empty">No accounts yet.</p>
      ) : (
        <DataTable
          columns={["Company", "Industry", "Employees", "Intent topic", "Score"]}
          rows={accounts.map((account) => [
            account.name,
            account.industry,
            account.employees.toLocaleString("en-US"),
            account.topic,
            String(account.score),
          ])}
        />
      )}
    </Sheet>
  )
}
