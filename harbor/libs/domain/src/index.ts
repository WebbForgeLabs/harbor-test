export const IN_MARKET_SCORE = 70

export type Account = {
  name: string
  industry: string
  employees: number
  topic: string
  score: number
}

export type Campaign = {
  name: string
  channel: string
  spendUsd: number
  reachPercent: number
  meetings: number
}

export function countInMarket(
  accounts: readonly Account[],
  threshold = IN_MARKET_SCORE,
): number {
  return accounts.filter((account) => account.score >= threshold).length
}

export function primaryReach(campaigns: readonly Campaign[]): number {
  if (campaigns.length === 0) {
    return 0
  }
  const primary = campaigns.reduce((best, campaign) =>
    campaign.spendUsd > best.spendUsd ? campaign : best,
  )
  return primary.reachPercent
}

export function formatSummary(inMarket: number, reachPercent: number): string {
  const noun = inMarket === 1 ? "account" : "accounts"
  return `${inMarket} ${noun} in market · ${reachPercent}% reached`
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount)
}
