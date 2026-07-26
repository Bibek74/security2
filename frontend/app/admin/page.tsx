"use client";

import { useCallback, useEffect, useState } from "react";
import axiosInstance from "@/lib/api/axios";
import { useTheme } from "@/lib/theme";

type Activity = {
  _id: string;
  actorName?: string;
  actorRole?: string;
  method: string;
  action: string;
  path: string;
  status: number;
  outcome: "success" | "denied" | "error" | "aborted";
  durationMs: number;
  createdAt: string;
};

export default function AdminDashboardPage() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalPosts, setTotalPosts] = useState(0);
  const [activities, setActivities] = useState<Activity[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsResponse, activityResponse] = await Promise.all([
        axiosInstance.get("/api/admin/users?page=1&limit=1"),
        axiosInstance.get("/api/admin/activity?page=1&limit=15"),
      ]);
      setTotalUsers(statsResponse.data?.pagination?.totalUsers ?? 0);
      setTotalPosts(statsResponse.data?.pagination?.totalPosts ?? 0);
      setActivities(activityResponse.data?.data ?? []);
    } catch (err: unknown) {
      const message = err && typeof err === "object" && "response" in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
        : undefined;
      setError(message || (err instanceof Error ? err.message : "Failed to load admin dashboard"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  const card = `rounded-2xl border p-6 shadow-xl ${isDark ? "border-white/15 bg-zinc-900/70" : "border-black/10 bg-white/85"}`;
  const outcomeClass = (outcome: Activity["outcome"]) => ({
    success: isDark ? "bg-emerald-400/10 text-emerald-300" : "bg-emerald-100 text-emerald-700",
    denied: isDark ? "bg-amber-400/10 text-amber-300" : "bg-amber-100 text-amber-700",
    error: "bg-red-500/10 text-red-400",
    aborted: "bg-red-500/10 text-red-400",
  }[outcome]);

  return (
    <div className="relative min-h-screen px-4 py-10 sm:px-8">
      <div className="relative mx-auto w-full max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className={`text-4xl font-extrabold ${isDark ? "text-amber-100" : "text-slate-900"}`}>Admin Overview</h1>
            <p className={isDark ? "text-slate-400" : "text-slate-600"}>Usage and security activity across Blogify.</p>
          </div>
          <button onClick={() => void loadDashboard()} disabled={loading} className={`rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50 ${isDark ? "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10" : "border-black/10 bg-white text-slate-700 hover:bg-slate-50"}`}>
            {loading ? "Refreshing…" : "Refresh activity"}
          </button>
        </div>

        {error && <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-red-400">{error}</div>}

        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
          {[["Total Users", totalUsers], ["Total Posts", totalPosts], ["Avg Posts/User", totalUsers ? (totalPosts / totalUsers).toFixed(1) : "0.0"]].map(([label, value]) => (
            <div key={label} className={card}>
              <p className={`text-xs uppercase tracking-widest ${isDark ? "text-slate-400" : "text-slate-500"}`}>{label}</p>
              <p className={`mt-3 text-4xl font-extrabold ${isDark ? "text-amber-100" : "text-slate-900"}`}>{value}</p>
            </div>
          ))}
        </div>

        <section className={`${card} overflow-hidden p-0`}>
          <div className={`flex items-center justify-between border-b px-6 py-5 ${isDark ? "border-white/10" : "border-black/10"}`}>
            <div>
              <h2 className={`text-xl font-bold ${isDark ? "text-white" : "text-slate-900"}`}>Recent activity</h2>
              <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>Latest API actions, retained for 90 days.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-190 text-left text-sm">
              <thead className={isDark ? "bg-black/20 text-slate-400" : "bg-slate-50 text-slate-600"}>
                <tr>{["Time", "User", "Action", "Endpoint", "Status", "Duration"].map((heading) => <th key={heading} className="px-5 py-3 font-semibold">{heading}</th>)}</tr>
              </thead>
              <tbody className={isDark ? "divide-y divide-white/8" : "divide-y divide-black/8"}>
                {!loading && activities.length === 0 && <tr><td colSpan={6} className={`px-5 py-10 text-center ${isDark ? "text-slate-400" : "text-slate-500"}`}>No activity has been recorded yet.</td></tr>}
                {activities.map((activity) => (
                  <tr key={activity._id} className={isDark ? "hover:bg-white/3" : "hover:bg-slate-50"}>
                    <td className={`whitespace-nowrap px-5 py-4 ${isDark ? "text-slate-300" : "text-slate-700"}`}>{new Date(activity.createdAt).toLocaleString()}</td>
                    <td className="px-5 py-4"><p className={isDark ? "text-slate-200" : "text-slate-800"}>{activity.actorName || "Anonymous"}</p><p className="text-xs text-slate-500">{activity.actorRole || "public"}</p></td>
                    <td className="px-5 py-4 capitalize">{activity.action}</td>
                    <td className={`max-w-75 truncate px-5 py-4 font-mono text-xs ${isDark ? "text-slate-300" : "text-slate-700"}`} title={activity.path}>{activity.method} {activity.path}</td>
                    <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${outcomeClass(activity.outcome)}`}>{activity.status} {activity.outcome}</span></td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-500">{activity.durationMs.toFixed(1)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
