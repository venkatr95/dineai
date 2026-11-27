const fs = require("fs");
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");
const config = getDefaultConfig(projectRoot);

const mobileModules = path.resolve(projectRoot, "node_modules");
const workspaceModules = path.resolve(workspaceRoot, "node_modules");
const mobileReactNative = path.resolve(mobileModules, "react-native");
const rootReactNative = path.resolve(workspaceModules, "react-native");

function hasPolyfills(directory) {
  return fs.existsSync(path.join(directory, "rn-get-polyfills.js"));
}

// Expo SDK 57 is built for react-native 0.86.3, which still ships rn-get-polyfills.js.
// npm also installed 0.87.1 at the repo root. Bundling both copies registers
// DebuggingOverlay twice and crashes startup. Prefer the copy Expo can load.
const reactNativeDir = [mobileReactNative, rootReactNative].find(hasPolyfills) ?? mobileReactNative;
const reactNativeModules = path.dirname(reactNativeDir);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [reactNativeModules, mobileModules, workspaceModules].filter(
  (directory, index, all) => all.indexOf(directory) === index,
);
config.resolver.disableHierarchicalLookup = true;
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  "react-native": reactNativeDir,
};

const duplicateReactNative = [mobileReactNative, rootReactNative].filter(
  (directory) => directory !== reactNativeDir && fs.existsSync(directory),
);

const previousResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = previousResolveRequest ?? context.resolveRequest;
  if (moduleName === "react-native" || moduleName.startsWith("react-native/")) {
    return resolve({ ...context, nodeModulesPaths: [reactNativeModules] }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

const originalGetPolyfills = config.serializer.getPolyfills?.bind(config.serializer);
config.serializer.getPolyfills = (ctx) => {
  if (!ctx?.platform) return [];
  try {
    if (originalGetPolyfills) return originalGetPolyfills(ctx);
  } catch {
    // The hoisted 0.87.1 package removed rn-get-polyfills.js.
  }
  return require(path.join(reactNativeDir, "rn-get-polyfills"))();
};

const originalBeforeMain = config.serializer.getModulesRunBeforeMainModule?.bind(config.serializer);
config.serializer.getModulesRunBeforeMainModule = () => {
  const modules = originalBeforeMain ? originalBeforeMain() : [];
  const initializeCore = require.resolve(path.join(reactNativeDir, "Libraries/Core/InitializeCore.js"));
  const duplicates = new Set(duplicateReactNative.map((directory) => directory.replace(/\\/g, "/").toLowerCase()));
  const rewritten = modules.map((modulePath) => {
    const normalized = modulePath.replace(/\\/g, "/").toLowerCase();
    const fromDuplicate = [...duplicates].some((directory) => normalized.startsWith(directory));
    return fromDuplicate ? initializeCore : modulePath;
  });
  if (!rewritten.some((modulePath) => modulePath.replace(/\\/g, "/").toLowerCase() === initializeCore.replace(/\\/g, "/").toLowerCase())) {
    rewritten.unshift(initializeCore);
  }
  return rewritten;
};

function escapedPath(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[/\\]/g, "[/\\\\]");
}

config.resolver.blockList = [
  ...(config.resolver.blockList ?? []),
  ...duplicateReactNative.map((directory) => new RegExp(`${escapedPath(directory)}(?:[/\\\\]|$)`)),
];

module.exports = config;
