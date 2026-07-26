"use client";

import { FormEvent, useState } from "react";
import { changePassword } from "@/lib/api/auth";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/lib/toast";

export default function ChangePasswordPage() {
  const { theme } = useTheme();
  const toast = useToast();
  const isDark = theme === "dark";
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (newPassword.length < 6 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword)) {
      setError("New password must be at least 6 characters with uppercase and lowercase letters.");
      return;
    }
    if (newPassword !== confirmPassword) { setError("New passwords do not match."); return; }
    if (newPassword === currentPassword) { setError("New password must be different from your current password."); return; }

    setSubmitting(true);
    try {
      const response = await changePassword({ current_password: currentPassword, new_password: newPassword, confirm_new_password: confirmPassword });
      toast.success(response.message || "Password updated successfully");
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change password");
    } finally { setSubmitting(false); }
  };

  const inputClass = `mt-2 w-full rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-amber-300/40 ${isDark ? "border-white/15 bg-black/30 text-white" : "border-slate-300 bg-white text-slate-900"}`;
  return (
    <div className="min-h-screen px-4 py-10 sm:px-8">
      <div className={`mx-auto max-w-xl rounded-3xl border p-7 shadow-2xl sm:p-8 ${isDark ? "border-white/15 bg-zinc-900/70" : "border-black/10 bg-white/90"}`}>
        <h1 className={`text-3xl font-extrabold ${isDark ? "text-amber-100" : "text-slate-900"}`}>Change password</h1>
        <p className={`mt-2 text-sm ${isDark ? "text-slate-400" : "text-slate-600"}`}>Confirm your current password before choosing a new one.</p>
        {error && <div role="alert" className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>}
        <form onSubmit={submit} className="mt-6 space-y-5">
          <label className={`block text-sm font-semibold ${isDark ? "text-slate-200" : "text-slate-700"}`}>Current password<input type={showPasswords ? "text" : "password"} autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputClass} /></label>
          <label className={`block text-sm font-semibold ${isDark ? "text-slate-200" : "text-slate-700"}`}>New password<input type={showPasswords ? "text" : "password"} autoComplete="new-password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} /></label>
          <label className={`block text-sm font-semibold ${isDark ? "text-slate-200" : "text-slate-700"}`}>Confirm new password<input type={showPasswords ? "text" : "password"} autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} /></label>
          <label className={`flex items-center gap-2 text-sm ${isDark ? "text-slate-300" : "text-slate-600"}`}><input type="checkbox" checked={showPasswords} onChange={(e) => setShowPasswords(e.target.checked)} /> Show passwords</label>
          <button type="submit" disabled={submitting} className="w-full rounded-xl bg-amber-300 px-5 py-3 font-bold text-slate-950 hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Updating…" : "Update password"}</button>
        </form>
      </div>
    </div>
  );
}
