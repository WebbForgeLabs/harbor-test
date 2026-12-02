import { describe, expect, it } from "vitest"
import {
  countInMarket,
  formatSummary,
  formatUsd,
  primaryReach,
  type Account,
  type Campaign,
} from "./index"

const account = (score: number, name = "Acme"): Account => ({
  name,
  industry: "manufacturing",
  employees: 100,
  topic: "plant maintenance",
  score,
})

const campaign = (
  spendUsd: number,
  reachPercent: number,
  name = "Campaign",
): Campaign => ({
  name,
  channel: "LinkedIn",
  spendUsd,
  reachPercent,
  meetings: 1,
})

describe("countInMarket", () => {
  it("counts a score of 70 and skips 69", () => {
    expect(countInMarket([account(70), account(69), account(82)])).toBe(2)
  })

  it("returns 0 for an empty list", () => {
    expect(countInMarket([])).toBe(0)
  })
})

describe("primaryReach", () => {
  it("uses the reach of the highest spend", () => {
    expect(primaryReach([campaign(8600, 41), campaign(12400, 64), campaign(4200, 22)])).toBe(64)
  })

  it("keeps the earlier campaign when spend ties", () => {
    expect(primaryReach([campaign(1000, 30, "first"), campaign(1000, 80, "second")])).toBe(30)
  })

  it("returns 0 for an empty list", () => {
    expect(primaryReach([])).toBe(0)
  })
})

describe("formatSummary", () => {
  it("pluralizes the locked sentence", () => {
    expect(formatSummary(3, 64)).toBe("3 accounts in market · 64% reached")
  })

  it("uses the singular when one account is in market", () => {
    expect(formatSummary(1, 64)).toBe("1 account in market · 64% reached")
  })
})

describe("formatUsd", () => {
  it("formats whole dollars", () => {
    expect(formatUsd(12400)).toBe("$12,400")
  })
})
