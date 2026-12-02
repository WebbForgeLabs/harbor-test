declare module "accounts/Page" {
  import type { ComponentType } from "react"
  const Page: ComponentType
  export default Page
}

declare module "accounts/summary" {
  export const inMarketCount: number
  export const buildId: string
}

declare module "ads/Page" {
  import type { ComponentType } from "react"
  const Page: ComponentType
  export default Page
}

declare module "ads/summary" {
  export const reachPercent: number
  export const buildId: string
}
