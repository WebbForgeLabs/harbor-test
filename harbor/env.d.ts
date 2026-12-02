declare module "*.css"

declare const process: {
  env: {
    HARBOR_BUILD_ID?: string
  }
}
