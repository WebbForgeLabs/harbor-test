import { primaryReach } from "@harbor/domain"
import { campaigns } from "./campaigns"

export const reachPercent = primaryReach(campaigns)
export const buildId = process.env.HARBOR_BUILD_ID ?? "local"
