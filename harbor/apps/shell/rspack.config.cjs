const { harborConfig } = require("../../scripts/mf-config.cjs")

module.exports = harborConfig({
  dir: __dirname,
  name: "shell",
  port: 8080,
  exposes: {},
  remotes: {
    accounts: "accounts@http://localhost:3011/remoteEntry.js",
    ads: "ads@http://localhost:3002/remoteEntry.js",
  },
})
