import type { Campaign } from "@harbor/domain"

export const campaigns: readonly Campaign[] = [
  {
    name: "Q1 plant managers",
    channel: "LinkedIn",
    spendUsd: 12400,
    reachPercent: 64,
    meetings: 18,
  },
  {
    name: "Spring facilities",
    channel: "Display",
    spendUsd: 8600,
    reachPercent: 41,
    meetings: 7,
  },
  {
    name: "Clinic CTV test",
    channel: "CTV",
    spendUsd: 4200,
    reachPercent: 22,
    meetings: 3,
  },
]
