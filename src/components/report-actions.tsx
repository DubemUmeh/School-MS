"use client";
import { useEffect, useState } from "react";

const button = "rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/[.06] disabled:opacity-40";
export function ReviewActions({ reportId }: { reportId: string }) {
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function review(action: "APPROVED" | "RETURNED") {
    if (action === "RETURNED" && !comment.trim()) { setMessage("Enter a reason before returning this report."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/results/" + reportId + "/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, comment }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Review action failed.");
      window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review action failed."); }
    finally { setBusy(false); }
  }
  return <div className="min-w-44 space-y-2"><input className="w-full rounded-lg border border-white/10 bg-[#101012] px-2 py-1.5 text-[11px] text-white" placeholder="Return reason (required)" value={comment} onChange={(e) => setComment(e.target.value)}/><div className="flex gap-1.5"><button className={button} disabled={busy} onClick={() => review("APPROVED")}>Approve</button><button className={button} disabled={busy} onClick={() => review("RETURNED")}>Return</button></div>{message&&<p className="text-[10px] text-rose-300">{message}</p>}</div>;
}

export function PublishAction({ reportId }: { reportId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function publish() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/results/" + reportId + "/publish", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to publish report.");
      window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to publish report."); }
    finally { setBusy(false); }
  }
  return <div><button className={button} disabled={busy} onClick={publish}>{busy ? "Publishing…" : "Publish"}</button>{message&&<p className="mt-1 text-[10px] text-rose-300">{message}</p>}</div>;
}

type Choice = { id: string; name: string; terms: Array<{ id: string; number: string }> };
export function GenerateReports() {
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [sessions, setSessions] = useState<Choice[]>([]);
  const [classId, setClassId] = useState("");
  const [termId, setTermId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    Promise.all([fetch("/api/classes").then((r) => r.json()), fetch("/api/sessions").then((r) => r.json())]).then(([c, s]) => {
      setClasses(c.classes ?? []); setSessions(s.sessions ?? []);
    }).catch(() => setMessage("Unable to load classes and terms."));
  }, []);
  async function generate() {
    if (!classId || !termId) { setMessage("Select a class and term."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/results/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classId, termId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Report generation failed.");
      setMessage("Generated " + data.generated + " individual student reports for management review.");
      window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Report generation failed."); }
    finally { setBusy(false); }
  }
  return <section className="dashboard-card mb-6 p-5"><h2 className="text-sm font-semibold">Generate class reports</h2><p className="mt-1 text-xs text-zinc-500">Creates individual report cards only when every subject sheet for the selected class and term has been submitted.</p><div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><label className="text-xs text-zinc-400">Class<select className="dashboard-input mt-1" value={classId} onChange={(e) => setClassId(e.target.value)}><option value="">Select class</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="text-xs text-zinc-400">Term<select className="dashboard-input mt-1" value={termId} onChange={(e) => setTermId(e.target.value)}><option value="">Select term</option>{sessions.flatMap((session) => session.terms.map((term) => ({ id: term.id, label: session.name + " · " + term.number.toLowerCase() }))).map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}</select></label><div className="flex items-end"><button className="rounded-xl bg-[#d9d6ff] px-4 py-2.5 text-xs font-semibold text-[#171525] disabled:opacity-40" disabled={busy} onClick={generate}>{busy ? "Generating…" : "Generate reports"}</button></div></div>{message&&<p className="mt-3 text-xs text-amber-200">{message}</p>}</section>;
}
