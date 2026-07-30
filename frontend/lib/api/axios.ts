import axios from "axios";
import { activityLogger } from "../activity-logger";

const SERVER_BASE_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:5000";

const CLIENT_BASE_URL = "/api/backend";

const baseURL = typeof window === "undefined" ? SERVER_BASE_URL : CLIENT_BASE_URL;

const axiosInstance = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

const requestStartedAt = new WeakMap<object, number>();

const readCookie = (name: string) => document.cookie
  .split(";")
  .map((cookie) => cookie.trim().split("="))
  .find(([key]) => key === name)?.[1];

let csrfRequest: Promise<string> | undefined;

const getCsrfToken = async () => {
  const existing = readCookie("csrf_token");
  if (existing) return decodeURIComponent(existing);

  csrfRequest ??= axios
    .get<{ csrfToken: string }>(`${CLIENT_BASE_URL}/api/auth/csrf-token`, { withCredentials: true })
    .then((response) => response.data.csrfToken)
    .finally(() => { csrfRequest = undefined; });
  return csrfRequest;
};

// Add request interceptor to include auth token from cookies
axiosInstance.interceptors.request.use(
  async (config) => {
    requestStartedAt.set(config, Date.now());
    activityLogger.info("api_request_started", {
      method: config.method?.toUpperCase() || "GET",
      url: activityLogger.safeUrl(config.url),
    });
    // Only run in browser environment
    if (typeof window !== "undefined") {
      // Get auth_token from cookies
      const cookies = document.cookie.split(";").reduce((acc, cookie) => {
        const [key, value] = cookie.trim().split("=");
        acc[key] = value;
        return acc;
      }, {} as Record<string, string>);

      const token = cookies.auth_token;
      
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;

        const method = config.method?.toUpperCase() || "GET";
        if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
          config.headers["X-CSRF-Token"] = await getCsrfToken();
        }
      }
    }
    return config;
  },
  (error) => {
    activityLogger.error("api_request_setup_failed", {
      message: error instanceof Error ? error.message : "Unknown request error",
    });
    return Promise.reject(error);
  }
);

axiosInstance.interceptors.response.use(
  (response) => {
    const startedAt = requestStartedAt.get(response.config);
    activityLogger.info("api_request_completed", {
      method: response.config.method?.toUpperCase() || "GET",
      url: activityLogger.safeUrl(response.config.url),
      status: response.status,
      durationMs: startedAt ? Date.now() - startedAt : undefined,
    });
    return response;
  },
  (error) => {
    const config = axios.isAxiosError(error) ? error.config : undefined;
    const startedAt = config ? requestStartedAt.get(config) : undefined;
    activityLogger.error("api_request_failed", {
      method: config?.method?.toUpperCase() || "UNKNOWN",
      url: activityLogger.safeUrl(config?.url),
      status: axios.isAxiosError(error) ? error.response?.status : undefined,
      durationMs: startedAt ? Date.now() - startedAt : undefined,
      message: error instanceof Error ? error.message : "Unknown API error",
    });
    return Promise.reject(error);
  },
);

export default axiosInstance;
