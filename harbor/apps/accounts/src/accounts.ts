import type { Account } from "@harbor/domain"

export const accounts: readonly Account[] = [
  {
    name: "Acme Metals",
    industry: "manufacturing",
    employees: 500,
    topic: "plant maintenance",
    score: 82,
  },
  {
    name: "Northwind Logistics",
    industry: "transportation",
    employees: 220,
    topic: "fleet telematics",
    score: 74,
  },
  {
    name: "Brightline Clinics",
    industry: "healthcare",
    employees: 90,
    topic: "patient scheduling",
    score: 71,
  },
  {
    name: "Cedar River Energy",
    industry: "utilities",
    employees: 340,
    topic: "grid modernization",
    score: 78,
  },
]
