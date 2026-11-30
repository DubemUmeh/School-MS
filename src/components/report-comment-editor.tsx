"use client";
import { useState } from "react";

export function ReportCommentEditor({ reportId, role, initialTeacherComment, initialPrincipalComment }: {
  reportId: string;
  role: "ADMIN" | "TEACHER" | "MANAGEMENT";
  initialTeacherComment: string | null;
  initialPrincipalComment: string | null;
}) {
  const [teacherComment, setTeacherComment] = useState(initialTeacherComment ?? "");
  const [principalComment, setPrincipalComment] = useState(initialPrincipalComment ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true); setMessage("");
    const body: Record<string,string> = {};
    if (role === "ADMIN" || role === "TEACHER") body.teacherComment = teacherComment;
    if (role === "ADMIN" || role === "MANAGEMENT") body.principalComment = principalComment;
    try {
      const response = await fetch("/api/results/" + reportId + "/comments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save comments.");
      setMessage("Saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save comments."); }
    finally { setBusy(false); }
  }
  return <div className="min-w-52 space-y-2">
    {(role === "ADMIN" || role === "TEACHER") && <label className="block text-[10px] text-zinc-500">Class teacher<textarea rows={2} className="mt-1 w-full rounded-lg border border-white/10 bg-[#101012] p-2 text-[11px] text-white" value={teacherComment} onChange={(e) => setTeacherComment(e.target.value)} /></label>}
    {(role === "ADMIN" || role === "MANAGEMENT") && <label className="block text-[10px] text-zinc-500">Headteacher<textarea rows={2} className="mt-1 w-full rounded-lg border border-white/10 bg-[#101012] p-2 text-[11px] text-white" value={principalComment} onChange={(e) => setPrincipalComment(e.target.value)} /></label>}
    <div className="flex items-center gap-2"><button className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/[.06] disabled:opacity-40" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save comments"}</button>{message&&<span className="text-[10px] text-emerald-300">{message}</span>}</div>
  </div>;
}
