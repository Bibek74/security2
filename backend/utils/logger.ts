export type LogLevel = "info" | "warn" | "error";

type LogDetails = Record<string, unknown>;

const shouldLog = (level: LogLevel) => {
    if (process.env.NODE_ENV === "test" && process.env.ENABLE_ACTIVITY_LOGS !== "true") {
        return false;
    }

    return true;
};

const write = (level: LogLevel, event: string, details: LogDetails = {}) => {
    if (!shouldLog(level)) return;

    const entry = JSON.stringify({
        timestamp: new Date().toISOString(),
        level,
        event,
        service: "blogify-backend",
        ...details
    });

    if (level === "error") console.error(entry);
    else if (level === "warn") console.warn(entry);
    else console.log(entry);
};

export const logger = {
    info: (event: string, details?: LogDetails) => write("info", event, details),
    warn: (event: string, details?: LogDetails) => write("warn", event, details),
    error: (event: string, details?: LogDetails) => write("error", event, details)
};
