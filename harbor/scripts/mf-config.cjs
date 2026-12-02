const path = require("path")
const rspack = require("@rspack/core")
const { withZephyr } = require("zephyr-rspack-plugin")

function harborConfig({ dir, name, port, exposes, remotes }) {
  const isDev = process.env.NODE_ENV !== "production"
  const eager = Object.keys(exposes).length === 0
  const config = {
    context: dir,
    entry: { main: "./src/index.tsx" },
    mode: isDev ? "development" : "production",
    // why: rspack serve enables lazy compilation by default, which breaks the async bootstrap boundary Module Federation needs.
    lazyCompilation: false,
    devServer: {
      port,
      hot: true,
      historyApiFallback: true,
      headers: { "Access-Control-Allow-Origin": "*" },
    },
    experiments: {
      css: true,
    },
    output: {
      publicPath: "auto",
      uniqueName: name,
      clean: true,
    },
    resolve: {
      extensions: [".tsx", ".ts", ".jsx", ".js"],
      alias: {
        "@harbor/domain": path.resolve(dir, "../../libs/domain/src/index.ts"),
        "@harbor/ui": path.resolve(dir, "../../libs/ui/src/index.tsx"),
      },
    },
    module: {
      rules: [
        { test: /\.css$/, type: "css" },
        {
          test: /\.tsx?$/,
          loader: "builtin:swc-loader",
          options: {
            jsc: {
              parser: { syntax: "typescript", tsx: true },
              transform: {
                react: { runtime: "automatic", development: isDev },
              },
            },
          },
        },
      ],
    },
    plugins: [
      new rspack.container.ModuleFederationPlugin({
        name,
        filename: "remoteEntry.js",
        exposes,
        remotes,
        shared: {
          react: { singleton: true, eager, requiredVersion: false },
          "react-dom": { singleton: true, eager, requiredVersion: false },
        },
      }),
      new rspack.DefinePlugin({
        "process.env.HARBOR_BUILD_ID": JSON.stringify(process.env.HARBOR_BUILD_ID || "local"),
      }),
      new rspack.HtmlRspackPlugin({ template: "./src/index.html", chunks: ["main"] }),
    ],
  }

  if (process.env.NODE_ENV === "production" && process.env.HARBOR_SKIP_ZEPHYR !== "1") {
    return withZephyr()(config)
  }
  return config
}

module.exports = { harborConfig }
