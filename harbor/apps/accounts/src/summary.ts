import { countInMarket } from "@harbor/domain"
import { accounts } from "./accounts"

export const inMarketCount = countInMarket(accounts)
export const buildId = process.env.HARBOR_BUILD_ID ?? "local"
