import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { PrintButton } from "@/components/print-button";
import Image from "next/image";

export default async function PortalResults() {
  const token = (await cookies()).get("student_portal")?.value;
  if (!token || !process.env.JWT_SECRET) redirect("/portal");
  let payload: { studentId: string; portal: boolean };
  try { payload = jwt.verify(token, process.env.JWT_SECRET) as { studentId: string; portal: boolean }; }
  catch { redirect("/portal"); }
  if (!payload.portal || !payload.studentId) redirect("/portal");

  const [student, school] = await Promise.all([
    prisma.student.findUnique({
      where: { id: payload.studentId, isActive: true },
      include: {
        enrollments: {
          include: {
            schoolClass: true,
            reports: {
              where: { status: "PUBLISHED" },
              orderBy: { updatedAt: "desc" },
              include: { term: { include: { session: true } }, subjects: { include: { subject: true }, orderBy: { subject: { name: "asc" } } } },
            },
          },
        },
      },
    }),
    prisma.schoolProfile.findUnique({ where: { id: "default" } }),
  ]);
  if (!student) redirect("/portal");
  const reports = student.enrollments.flatMap((enrollment) => enrollment.reports.map((report) => ({ enrollment, report })));

  return <main className="min-h-screen bg-[#0b0b0c] px-3 py-8 text-white sm:px-5">
    <style>{`
      @page { size: A4 landscape; margin: 10mm; }
      @media print {
        html, body { background: #fff !important; }
        body { color: #111 !important; }
        .portal-header, .print-hidden { display: none !important; }
        .report-sheet { width: 100% !important; max-width: none !important; margin: 0 0 10mm !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
        .report-sheet:last-child { break-after: auto; page-break-after: auto; }
        .report-sheet table { font-size: 9pt !important; }
        .report-sheet th, .report-sheet td { padding: 5px 7px !important; }
        .report-sheet * { color: #111 !important; }
      }
    `}</style>
    <div className="portal-header mx-auto mb-7 flex max-w-6xl items-center justify-between gap-4">
      <div><p className="text-xs uppercase tracking-[.2em] text-zinc-500">Student / parent result portal</p><h1 className="mt-2 text-2xl font-semibold">{student.firstName} {student.lastName}</h1><p className="mt-1 text-sm text-zinc-500">{student.admissionNo}</p></div>
      <div className="flex items-center gap-2"><PrintButton /><form action={async () => { "use server"; (await cookies()).delete("student_portal"); redirect("/portal"); }}><button className="rounded-xl border border-white/10 px-4 py-2 text-xs text-zinc-300">Sign out</button></form></div>
    </div>
    <div className="mx-auto max-w-6xl">
      {reports.length ? reports.map(({ enrollment, report }) => {
        const totalMarks = report.subjects.reduce((sum, item) => sum + Number(item.totalScore), 0);
        const maximumMarks = report.subjects.reduce((sum, item) => sum + Number(item.maxScore), 0);
        return <article key={report.id} className="report-sheet mb-7 rounded-xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-xl sm:p-8">
          <header className="flex items-center justify-between gap-4 border-b-2 border-zinc-900 pb-4">
            <div className="flex min-w-0 items-center gap-4">
              {school?.logoUrl ? <Image src={school.logoUrl} alt="School logo" width={64} height={64} unoptimized className="h-16 w-16 object-contain" /> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-xs font-bold text-zinc-500">LOGO</div>}
              <div><h2 className="text-xl font-bold uppercase tracking-wide">{school?.schoolName ?? "School Name"}</h2><p className="mt-1 text-xs text-zinc-600">{school?.address ?? ""}</p><p className="text-xs text-zinc-600">{[school?.phone, school?.email].filter(Boolean).join(" · ")}</p></div>
            </div>
            <div className="text-right"><p className="text-sm font-semibold uppercase">{school?.reportTitle ?? "Termly Academic Report"}</p><p className="mt-1 text-xs text-zinc-600">{report.term.number.toLowerCase()} term</p></div>
          </header>
          <section className="grid grid-cols-2 gap-x-8 gap-y-2 py-4 text-xs sm:grid-cols-3">
            <p><span className="font-semibold">Registration number:</span> {student.admissionNo}</p>
            <p><span className="font-semibold">Name:</span> {student.lastName.toUpperCase()}, {student.firstName.toUpperCase()} {student.middleName?.toUpperCase() ?? ""}</p>
            <p><span className="font-semibold">Class:</span> {enrollment.schoolClass.name}</p>
            <p><span className="font-semibold">Academic session:</span> {report.term.session.name}</p>
            <p><span className="font-semibold">Term:</span> {report.term.number.toLowerCase()} term</p>
            <p><span className="font-semibold">Resumption date:</span> {report.term.resumptionDate ? report.term.resumptionDate.toLocaleDateString() : "Not announced"}</p>
          </section>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead><tr className="bg-zinc-100"><th className="border border-zinc-400 px-3 py-2">Subject</th><th className="border border-zinc-400 px-3 py-2 text-center">1st Test (20)</th><th className="border border-zinc-400 px-3 py-2 text-center">2nd Test (20)</th><th className="border border-zinc-400 px-3 py-2 text-center">Exam (60)</th><th className="border border-zinc-400 px-3 py-2 text-center">Total</th><th className="border border-zinc-400 px-3 py-2 text-center">Grade</th><th className="border border-zinc-400 px-3 py-2">Remark</th></tr></thead>
              <tbody>{report.subjects.map((item) => <tr key={item.id}><td className="border border-zinc-400 px-3 py-2 font-medium">{item.subject.name}</td><td className="border border-zinc-400 px-3 py-2 text-center">{Number(item.firstTest).toFixed(1)}</td><td className="border border-zinc-400 px-3 py-2 text-center">{Number(item.secondTest).toFixed(1)}</td><td className="border border-zinc-400 px-3 py-2 text-center">{Number(item.examination).toFixed(1)}</td><td className="border border-zinc-400 px-3 py-2 text-center font-semibold">{Number(item.totalScore).toFixed(1)}</td><td className="border border-zinc-400 px-3 py-2 text-center font-bold">{item.grade}</td><td className="border border-zinc-400 px-3 py-2">{item.remark ?? "—"}</td></tr>)}</tbody>
              <tfoot><tr className="bg-zinc-100 font-bold"><td className="border border-zinc-400 px-3 py-2">Total ({report.subjects.length} subjects)</td><td className="border border-zinc-400 px-3 py-2 text-center">—</td><td className="border border-zinc-400 px-3 py-2 text-center">—</td><td className="border border-zinc-400 px-3 py-2 text-center">—</td><td className="border border-zinc-400 px-3 py-2 text-center">{totalMarks.toFixed(1)} / {maximumMarks.toFixed(0)}</td><td className="border border-zinc-400 px-3 py-2 text-center">—</td><td className="border border-zinc-400 px-3 py-2">—</td></tr></tfoot>
            </table>
          </div>
          <section className="mt-4 grid grid-cols-2 gap-3 border-y border-zinc-300 py-3 text-xs sm:grid-cols-4">
            <p><span className="font-semibold">Total marks:</span> {totalMarks.toFixed(1)} / {maximumMarks.toFixed(0)}</p>
            <p><span className="font-semibold">Overall average:</span> {Number(report.average).toFixed(2)}%</p>
            <p><span className="font-semibold">Class position:</span> {report.position ?? "—"}</p>
            <p><span className="font-semibold">Subjects offered:</span> {report.subjects.length}</p>
          </section>
          <section className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
            <div><p className="font-bold uppercase">Class teacher&apos;s comment</p><p className="mt-2 min-h-12 border-b border-zinc-300 pb-2">{report.teacherComment ?? " "}</p></div>
            <div><p className="font-bold uppercase">Headteacher&apos;s comment</p><p className="mt-2 min-h-12 border-b border-zinc-300 pb-2">{report.principalComment ?? " "}</p></div>
          </section>
          <section className="mt-8 grid grid-cols-2 gap-12 text-xs">
            <div className="border-t border-zinc-700 pt-2">Class teacher&apos;s signature</div>
            <div className="border-t border-zinc-700 pt-2">Headteacher&apos;s signature</div>
          </section>
          <p className="mt-5 text-center text-[10px] text-zinc-500">This report card was issued electronically by {school?.schoolName ?? "the school"}.</p>
        </article>;
      }) : <div className="rounded-2xl border border-white/10 bg-[#171719] px-6 py-14 text-center"><h2 className="text-sm font-semibold">No published results</h2><p className="mt-2 text-xs text-zinc-500">There are currently no published report cards for this student.</p></div>}
    </div>
  </main>;
}
