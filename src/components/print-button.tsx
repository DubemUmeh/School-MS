"use client";
export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-xl bg-[#d9d6ff] px-4 py-2 text-xs font-semibold text-[#171525] print:hidden">Print / Save as PDF</button>;
}
