#!/usr/bin/env node

import updateNotifier from "update-notifier";
import { makeOpenupmCli } from "./cli/index.js";
import { makeStreamLogger } from "./cli/logger.js";
import type { DebugLog } from "./domain/logging.js";
import {
  getAllRegistryPackumentsUsing,
  getAuthTokenUsing,
  getRegistryPackumentUsing,
  searchRegistryUsing,
} from "./io/registry.js";
import { packageJson } from "./package-json.js";

// Composition root

// Terminal output is asynchronous on Windows, so it could get cut off when we
// call process.exit right after logging. Make every stream blocking, including
// redirected output, like npmlog's set-blocking did.
for (const stream of [process.stdout, process.stderr]) {
  const handle = (
    stream as { _handle?: { setBlocking?: (blocking: boolean) => void } }
  )._handle;
  handle?.setBlocking?.(true);
}

const log = makeStreamLogger();

const debugLogToConsole: DebugLog = async function (message, context) {
  const contextMessage =
    context !== undefined
      ? `\n${
          context instanceof Error
            ? context.toString()
            : JSON.stringify(context, null, 2)
        }`
      : "";
  return log.verbose("", `${message}${contextMessage}`);
};

const fetchPackument = getRegistryPackumentUsing(debugLogToConsole);
const searchRegistry = searchRegistryUsing(debugLogToConsole);
const fetchAllPackuments = getAllRegistryPackumentsUsing(debugLogToConsole);
const getAuthToken = getAuthTokenUsing(debugLogToConsole);

const openupmCli = makeOpenupmCli(
  fetchPackument,
  searchRegistry,
  fetchAllPackuments,
  getAuthToken,
  log,
  debugLogToConsole
);

// Update in case of update. Skip the check in CI so builds do not depend on
// a third-party request.
const ciValue = process.env["CI"];
const isCi =
  ciValue !== undefined &&
  ciValue !== "" &&
  ciValue !== "0" &&
  ciValue.toLowerCase() !== "false";
if (!isCi) {
  const notifier = updateNotifier({ pkg: packageJson });
  notifier.notify();
}

// Run app

openupmCli.parse(process.argv);

// print help if no command is given
if (openupmCli.args.length === 0) openupmCli.help();
