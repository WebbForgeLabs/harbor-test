const { harborConfig } = require("../../scripts/mf-config.cjs")

module.exports = harborConfig({
  dir: __dirname,
  name: "accounts",
  port: 3011,
  exposes: {
    "./Page": "./src/Page.tsx",
    "./summary": "./src/summary.ts",
  },
  remotes: {},
})
