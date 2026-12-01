"use client";
import { useState } from "react";

export function StudentPinAction({ studentId }: { studentId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function reset() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/students/" + studentId + "/pin", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to reset PIN.");
      setMessage("New one-time PIN: " + data.temporaryPin);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to reset PIN.");
    } finally { setBusy(false); }
  }
  return <div className="min-w-36"><button type="button" className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/[.06] disabled:opacity-40" disabled={busy} onClick={reset}>{busy ? "Creating…" : "Reset portal PIN"}</button>{message&&<p className="mt-1 max-w-48 break-words text-[10px] text-amber-200">{message}</p>}</div>;
}
