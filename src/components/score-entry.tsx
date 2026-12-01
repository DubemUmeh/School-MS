"use client";
import { useState } from "react";

type SheetSummary = { id: string; status: string; title: string };
type Assessment = { id: string; name: string; type: string; maxScore: number | string };
type Enrollment = { id: string; student: { admissionNo: string; firstName: string; lastName: string } };
type ScoreRow = { assessmentId: string; enrollmentId: string; score: number | string };
type SheetDetail = { sheet: { status: string; assessments: Assessment[] }; enrollments: Enrollment[]; scores: ScoreRow[]; correctionMode?: boolean };
const button = "rounded-xl border border-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/[.06] disabled:opacity-40";
export function ScoreEntry({ sheets }: { sheets: SheetSummary[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<SheetDetail | null>(null);
  const [values, setValues] = useState<Record<string,string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function openSheet(id: string) {
    setSelected(id); setMessage(""); setDetail(null); setBusy(true);
    try {
      const response = await fetch("/api/result-sheets/" + id + "/scores");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load score sheet.");
      setDetail(data);
      const next: Record<string,string> = {};
      for (const row of data.scores as ScoreRow[]) next[row.assessmentId + ":" + row.enrollmentId] = String(row.score);
      setValues(next);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to load score sheet."); }
    finally { setBusy(false); }
  }
  async function save(submit: boolean) {
    if (!selected || !detail) return;
    setBusy(true); setMessage("");
    try {
      const scores = Object.entries(values).filter(([, value]) => value.trim() !== "").map(([key, value]) => {
        const parts = key.split(":");
        return { assessmentId: parts[0], enrollmentId: parts.slice(1).join(":"), score: Number(value) };
      });
      const response = await fetch("/api/result-sheets/" + selected + "/scores", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scores }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save scores.");
      if (submit) {
        const submitted = await fetch("/api/result-sheets/" + selected + "/submit", { method: "POST" });
        const submitData = await submitted.json();
        if (!submitted.ok) throw new Error(submitData.error ?? "Unable to submit score sheet.");
        setMessage("Scores saved and submitted for report generation.");
        window.location.reload();
      } else setMessage(detail.correctionMode ? (data.message ?? "Score corrections saved.") : "Saved " + data.saved + " score entries.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save scores."); }
    finally { setBusy(false); }
  }
  return <section className="dashboard-card mt-6 p-5"><div className="mb-4"><h2 className="text-sm font-semibold">Enter assessment scores</h2><p className="mt-1 text-xs text-zinc-500">Each student has three fixed components: 1st Test (20), 2nd Test (20), and Exam (60). All scores are required before submission.</p></div>
    {sheets.length ? <div className="flex flex-wrap gap-2">{sheets.map((sheet) => <button key={sheet.id} className={selected === sheet.id ? "rounded-xl bg-white px-3 py-2 text-xs font-semibold text-black" : button} disabled={sheet.status === "LOCKED"} onClick={() => openSheet(sheet.id)}>{sheet.title} · {sheet.status.replaceAll("_"," ")}</button>)}</div> : <p className="text-xs text-zinc-500">No editable result sheets are assigned to your account.</p>}
    {busy && !detail && <p className="mt-4 text-xs text-zinc-400">Loading score sheet…</p>}
    {detail && <><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3 pr-3">Admission no.</th><th className="pb-3 pr-3">Student</th>{detail.sheet.assessments.map((assessment) => <th key={assessment.id} className="pb-3 pr-3">{assessment.name} ({Number(assessment.maxScore)})</th>)}</tr></thead><tbody>{detail.enrollments.map((enrollment) => <tr key={enrollment.id} className="border-t border-white/[.07]"><td className="py-2 pr-3 text-zinc-400">{enrollment.student.admissionNo}</td><td className="py-2 pr-3">{enrollment.student.lastName}, {enrollment.student.firstName}</td>{detail.sheet.assessments.map((assessment) => <td key={assessment.id} className="py-2 pr-3"><input aria-label={assessment.name + " score for " + enrollment.student.admissionNo} className="w-20 rounded-lg border border-white/10 bg-[#101012] px-2 py-2 text-xs text-white outline-none focus:border-violet-300" type="number" min="0" max={Number(assessment.maxScore)} step="0.5" value={values[assessment.id + ":" + enrollment.id] ?? ""} onChange={(e) => setValues((current) => ({ ...current, [assessment.id + ":" + enrollment.id]: e.target.value }))}/></td>)}</tr>)}</tbody></table></div><div className="mt-4 flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => save(false)}>{detail.correctionMode ? "Save returned-report corrections" : "Save draft scores"}</button>{!detail.correctionMode && <button className="rounded-xl bg-[#d9d6ff] px-3 py-2 text-xs font-semibold text-[#171525] disabled:opacity-40" disabled={busy} onClick={() => save(true)}>Save and submit sheet</button>}</div></>}
    {message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}
  </section>;
}
