import { formatUsd } from "@harbor/domain"
import { campaigns } from "./campaigns"
import { DataTable, Sheet } from "@harbor/ui"

export default function Page() {
  return (
    <Sheet
      title="Ads"
      lede="Campaigns aimed at the target list. The summary uses the reach of the campaign with the highest spend."
    >
      {campaigns.length === 0 ? (
        <p className="empty">No campaigns yet.</p>
      ) : (
        <DataTable
          columns={["Campaign", "Channel", "Spend", "Reach", "Meetings"]}
          rows={campaigns.map((campaign) => [
            campaign.name,
            campaign.channel,
            formatUsd(campaign.spendUsd),
            `${campaign.reachPercent}%`,
            String(campaign.meetings),
          ])}
        />
      )}
    </Sheet>
  )
}
