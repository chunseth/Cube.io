const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

// iOS loads the precompiled frameworks before any JavaScript can run.
// Inspect the actual Swift imports, since npm accepts incompatible patch versions.
function coreSymbols(pkg, framework, mode, slice, flags) {
  const archive = path.join(
    path.dirname(require.resolve(`${pkg}/package.json`)),
    "prebuilds/output",
    mode,
    "xcframeworks",
    `${framework}.tar.gz`,
  );
  const binary = execFileSync(
    "tar",
    [
      "-xOzf",
      archive,
      `${framework}.xcframework/${slice}/${framework}.framework/${framework}`,
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const names = execFileSync("xcrun", ["nm", "-arch", "arm64", flags, "-"], {
    input: binary,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  const symbols = names
    .split("\n")
    .filter((s) => s.startsWith("_$s15ExpoModulesCore"));
  assert.ok(symbols.length, `No ExpoModulesCore symbols found in ${framework}`);
  return new Set(symbols);
}

for (const [mode, slice] of [
  ["release", "ios-arm64"],
  ["debug", "ios-arm64_x86_64-simulator"],
]) {
  test(
    `iOS ${mode} ExpoModulesCore exports the Swift symbols ExpoFileSystem imports`,
    { skip: process.platform !== "darwin" },
    () => {
      const provided = coreSymbols(
        "expo-modules-core",
        "ExpoModulesCore",
        mode,
        slice,
        "-gjU",
      );
      const required = coreSymbols(
        "expo-file-system",
        "ExpoFileSystem",
        mode,
        slice,
        "-ju",
      );
      assert.deepEqual([...required.difference(provided)], []);
    },
  );
}
