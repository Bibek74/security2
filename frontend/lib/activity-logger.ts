export type ActivityLevel = "info" | "warn" | "error";

type ActivityDetails = Record<string, unknown>;

const sanitizeUrl = (url?: string) => {
  if (!url) return "unknown";
  const queryIndex = url.indexOf("?");
  return queryIndex === -1 ? url : `${url.slice(0, queryIndex)}?[redacted]`;
};

const write = (level: ActivityLevel, event: string, details: ActivityDetails = {}) => {
  if (process.env.NODE_ENV === "test") return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    service: "blogify-frontend",
    ...details,
  };

  if (level === "error") console.error("[activity]", entry);
  else if (level === "warn") console.warn("[activity]", entry);
  else console.info("[activity]", entry);
};

export const activityLogger = {
  info: (event: string, details?: ActivityDetails) => write("info", event, details),
  warn: (event: string, details?: ActivityDetails) => write("warn", event, details),
  error: (event: string, details?: ActivityDetails) => write("error", event, details),
  safeUrl: sanitizeUrl,
};
