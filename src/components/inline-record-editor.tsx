"use client";
import { FormEvent, useState } from "react";

export type EditorField = {
  name: string;
  label: string;
  type?: "text" | "email" | "number" | "date" | "password" | "checkbox" | "select";
  value?: string | boolean | number | null;
  required?: boolean;
  options?: Array<{ id: string; label: string }>;
};

export function InlineRecordEditor({ endpoint, fields, allowDelete = false, deleteLabel = "Delete", title = "Edit record" }: {
  endpoint: string;
  fields: EditorField[];
  allowDelete?: boolean;
  deleteLabel?: string;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {};
    for (const field of fields) {
      if (field.type === "checkbox") body[field.name] = data.get(field.name) === "on";
      else body[field.name] = data.get(field.name);
    }
    try {
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to update record.");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update record.");
    } finally { setBusy(false); }
  }
  async function remove() {
    if (!allowDelete || !window.confirm("Are you sure? This action may be restricted by academic records.")) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to remove record.");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to remove record.");
    } finally { setBusy(false); }
  }
  return <div className="min-w-28">
    <button type="button" className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-white/[.06]" onClick={() => setOpen((value) => !value)}>{open ? "Close" : title}</button>
    {open && <form onSubmit={save} className="mt-2 min-w-56 space-y-2 rounded-xl border border-white/10 bg-[#111113] p-3">
      {fields.map((field) => <label key={field.name} className="block text-[10px] text-zinc-500">{field.label}
        {field.type === "select" ? <select className="dashboard-input mt-1" name={field.name} defaultValue={String(field.value ?? "")} required={field.required}><option value="">Select</option>{(field.options ?? []).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select>
        : field.type === "checkbox" ? <input className="ml-2 mt-1 align-middle" type="checkbox" name={field.name} defaultChecked={Boolean(field.value)} />
        : <input className="dashboard-input mt-1" name={field.name} type={field.type ?? "text"} defaultValue={field.type === "password" ? "" : String(field.value ?? "")} required={field.required} />}
      </label>)}
      <div className="flex flex-wrap gap-2"><button disabled={busy} className="rounded-lg bg-[#d9d6ff] px-3 py-1.5 text-[11px] font-semibold text-[#171525]">{busy ? "Saving…" : "Save changes"}</button>{allowDelete && <button type="button" disabled={busy} onClick={remove} className="rounded-lg border border-rose-400/20 px-3 py-1.5 text-[11px] text-rose-300">{deleteLabel}</button>}</div>
      {message&&<p className="break-words text-[10px] text-rose-300">{message}</p>}
    </form>}
  </div>;
}
