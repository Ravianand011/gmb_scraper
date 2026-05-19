import fs from "node:fs";
import path from "node:path";
import pino from "pino";

const logsDir = path.join(process.cwd(), "logs");

/**
 * Ensures the logs directory exists on disk.
 */
function ensureLogsDir(): void {
  try {
    fs.mkdirSync(logsDir, { recursive: true });
  } catch {
    /* ignore */
  }
}

ensureLogsDir();

const logFile = path.join(logsDir, "scraper.log");

/**
 * Root application logger (JSON to file + stdout).
 */
export const logger = pino(
  {
    name: "gmb-scraper",
    level: process.env.LOG_LEVEL ?? "info",
  },
  pino.multistream([
    { level: "debug", stream: pino.destination({ dest: logFile, sync: false }) },
    { level: "debug", stream: process.stdout },
  ]),
);

/**
 * Creates a child logger with a fixed context name (e.g. scraper module).
 * @param context - Short label for log lines
 */
export function createChildLogger(context: string): pino.Logger {
  return logger.child({ context });
}
