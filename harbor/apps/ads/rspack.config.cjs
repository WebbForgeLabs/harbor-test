const { harborConfig } = require("../../scripts/mf-config.cjs")

module.exports = harborConfig({
  dir: __dirname,
  name: "ads",
  port: 3002,
  exposes: {
    "./Page": "./src/Page.tsx",
    "./summary": "./src/summary.ts",
  },
  remotes: {},
})
