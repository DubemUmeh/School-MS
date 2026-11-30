import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { PageHeading, Panel, StatusPill } from "@/components/ui";
import { ReviewActions } from "@/components/report-actions";
import { ReportCommentEditor } from "@/components/report-comment-editor";

export default async function ReviewStudentReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(["ADMIN", "MANAGEMENT", "TEACHER"]);
  const { id } = await params;
  const report = await prisma.studentReport.findUnique({
    where: { id },
    include: {
      enrollment: { include: { student: true, schoolClass: true } },
      term: { include: { session: true } },
      subjects: { include: { subject: true }, orderBy: { subject: { name: "asc" } } },
      approvals: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!report) notFound();

  if (user.role === "TEACHER") {
    const assignmentCount = await prisma.teacherAssignment.count({
      where: {
        teacher: { userId: user.id },
        termId: report.termId,
        classSubject: { classId: report.enrollment.classId },
      },
    });
    if (!assignmentCount) notFound();
  }

  const school = await prisma.schoolProfile.findUnique({ where: { id: "default" } });
  const totalMarks = report.subjects.reduce((sum, row) => sum + Number(row.totalScore), 0);
  const maximumMarks = report.subjects.reduce((sum, row) => sum + Number(row.maxScore), 0);
  const canReview = user.role === "ADMIN" || user.role === "MANAGEMENT";
  const canEditComments = report.status !== "APPROVED" && report.status !== "PUBLISHED" && report.status !== "SUPERSEDED";

  return <>
    <PageHeading
      title="Individual report review"
      description="Inspect every subject score, total, grade, remarks and report comments before taking action."
      action={<Link href="/approvals" className="rounded-xl border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:bg-white/[.06]">Back to review queue</Link>}
    />
    <Panel title="Student and term details" description={"Report version " + report.version}>
      <div className="grid gap-3 text-xs sm:grid-cols-3">
        <p><span className="text-zinc-500">Student:</span> {report.enrollment.student.lastName}, {report.enrollment.student.firstName} {report.enrollment.student.middleName ?? ""}</p>
        <p><span className="text-zinc-500">Admission number:</span> {report.enrollment.student.admissionNo}</p>
        <p><span className="text-zinc-500">Class:</span> {report.enrollment.schoolClass.name}</p>
        <p><span className="text-zinc-500">Session:</span> {report.term.session.name}</p>
        <p><span className="text-zinc-500">Term:</span> {report.term.number.toLowerCase()} term</p>
        <p><span className="text-zinc-500">Resumption date:</span> {report.term.resumptionDate ? report.term.resumptionDate.toLocaleDateString() : "Not configured"}</p>
        <p><span className="text-zinc-500">Status:</span> <StatusPill status={report.status} /></p>
        <p><span className="text-zinc-500">Class position:</span> {report.position ?? "—"}</p>
        <p><span className="text-zinc-500">Subjects offered:</span> {report.subjects.length}</p>
      </div>
    </Panel>

    <Panel title="Subject results" description="Fixed score composition: 20 + 20 + 60 = 100">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="text-zinc-500"><tr><th className="pb-3">Subject</th><th className="pb-3 text-center">1st Test (20)</th><th className="pb-3 text-center">2nd Test (20)</th><th className="pb-3 text-center">Exam (60)</th><th className="pb-3 text-center">Total</th><th className="pb-3 text-center">Grade</th><th className="pb-3">Remark</th></tr></thead>
          <tbody>
            {report.subjects.map((row) => (
              <tr key={row.id} className="border-t border-white/[.07]">
                <td className="py-3 pr-3 font-medium">{row.subject.name}</td>
                <td className="py-3 text-center">{Number(row.firstTest).toFixed(1)}</td>
                <td className="py-3 text-center">{Number(row.secondTest).toFixed(1)}</td>
                <td className="py-3 text-center">{Number(row.examination).toFixed(1)}</td>
                <td className="py-3 text-center font-semibold">{Number(row.totalScore).toFixed(1)}</td>
                <td className="py-3 text-center font-bold">{row.grade}</td>
                <td className="py-3">{row.remark ?? "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="border-t border-white/10 font-semibold"><td className="py-3">Totals</td><td colSpan={3} className="py-3 text-right">All subject marks</td><td className="py-3 text-center">{totalMarks.toFixed(1)} / {maximumMarks.toFixed(0)}</td><td colSpan={2} className="py-3" /></tr></tfoot>
        </table>
      </div>
      <div className="mt-4 grid gap-3 border-t border-white/[.07] pt-4 sm:grid-cols-3">
        <div><p className="text-xs text-zinc-500">Total marks</p><p className="mt-1 text-lg font-semibold tabular-nums">{totalMarks.toFixed(1)} / {maximumMarks.toFixed(0)}</p></div>
        <div><p className="text-xs text-zinc-500">Overall average</p><p className="mt-1 text-lg font-semibold tabular-nums">{Number(report.average).toFixed(2)}%</p></div>
        <div><p className="text-xs text-zinc-500">Class position</p><p className="mt-1 text-lg font-semibold tabular-nums">{report.position ?? "—"}</p></div>
      </div>
    </Panel>

    <Panel title="Report comments">
      {report.approvals[0]?.comment && report.status === "RETURNED" && <p className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/[.05] p-3 text-xs text-rose-200">Latest return reason: {report.approvals[0].comment}</p>}
      {canEditComments ? (
        <ReportCommentEditor reportId={report.id} role={user.role} initialTeacherComment={report.teacherComment} initialPrincipalComment={report.principalComment} />
      ) : (
        <div className="grid gap-4 text-xs sm:grid-cols-2">
          <div><p className="font-semibold text-zinc-400">Class teacher</p><p className="mt-2">{report.teacherComment ?? "No comment."}</p></div>
          <div><p className="font-semibold text-zinc-400">Headteacher</p><p className="mt-2">{report.principalComment ?? "No comment."}</p></div>
        </div>
      )}
    </Panel>

    {canReview && (report.status === "READY_FOR_REVIEW" || report.status === "RETURNED") && (
      <Panel title="Management decision" description="Approve this student report or return it with a correction reason.">
        <ReviewActions reportId={report.id} />
      </Panel>
    )}
    <p className="text-xs text-zinc-500">School: {school?.schoolName ?? "School Name"} · Headteacher: {school?.headteacherName ?? "Not configured"}</p>
  </>;
}
