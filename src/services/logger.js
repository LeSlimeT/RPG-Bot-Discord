import "dotenv/config";

const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const configuredLevel = process.env.LOG_LEVEL ?? "info";

function write(level, message, context = {}) {
  if ((levels[level] ?? 20) < (levels[configuredLevel] ?? 20)) return;
  const record = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...context
  };
  const output = JSON.stringify(record);
  if (level === "error") console.error(output);
  else if (level === "warn") console.warn(output);
  else console.log(output);
}

export const logger = Object.freeze({
  debug: (message, context) => write("debug", message, context),
  info: (message, context) => write("info", message, context),
  warn: (message, context) => write("warn", message, context),
  error: (message, context) => write("error", message, context)
});
