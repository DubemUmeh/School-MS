import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { PageHeading, StatCard, Panel, StatusPill, EmptyState } from "@/components/ui";
import { AdminForms } from "@/components/admin-forms";
import { ScoreEntry } from "@/components/score-entry";
import { GenerateReports, ReviewActions, PublishAction } from "@/components/report-actions";
import { StudentPinAction } from "@/components/student-pin-action";
import { ReportCommentEditor } from "@/components/report-comment-editor";
import { InlineRecordEditor } from "@/components/inline-record-editor";
import { GraduationCap, Users, Layers3, FileCheck2, ClipboardList, BookOpen, CalendarDays, CheckCircle2, RotateCcw, FileText } from "lucide-react";

type Role = "ADMIN" | "TEACHER" | "MANAGEMENT";
export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const allowed: Record<string, Role[]> = {
    admin: ["ADMIN"], teacher: ["TEACHER"], management: ["MANAGEMENT"],
    students: ["ADMIN", "TEACHER", "MANAGEMENT"], classes: ["ADMIN", "TEACHER", "MANAGEMENT"],
    subjects: ["ADMIN", "TEACHER", "MANAGEMENT"], teachers: ["ADMIN", "MANAGEMENT"],
    sessions: ["ADMIN", "MANAGEMENT"], scores: ["ADMIN", "TEACHER"],
    approvals: ["ADMIN", "MANAGEMENT", "TEACHER"], results: ["ADMIN", "TEACHER", "MANAGEMENT"],
    settings: ["ADMIN"],
  };
  if (!allowed[section]) notFound();
  const user = await requireRole(allowed[section]);

  if (section === "admin") {
    const [students, teachers, classes, submitted, approved, recent] = await Promise.all([
      prisma.student.count({ where: { isActive: true } }),
      prisma.teacher.count(),
      prisma.schoolClass.count(),
      prisma.resultSheet.count({ where: { status: "SUBMITTED" } }),
      prisma.studentReport.count({ where: { status: "APPROVED" } }),
      prisma.studentReport.findMany({ take: 8, orderBy: { updatedAt: "desc" }, include: { enrollment: { include: { student: true, schoolClass: true } }, term: { include: { session: true } } } }),
    ]);
    return <>
      <PageHeading title="Overview" description="Academic operations and result processing at a glance." action={<span className="rounded-full border border-white/10 px-3 py-2 text-xs text-zinc-400">Single-school workspace</span>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Enrolled students" value={students} detail="Active student records" icon={GraduationCap} tone="blue" />
        <StatCard label="Teaching staff" value={teachers} detail="Registered teachers" icon={Users} tone="lilac" />
        <StatCard label="Classes" value={classes} detail="Academic groups" icon={Layers3} tone="yellow" />
        <StatCard label="Submitted sheets" value={submitted} detail="Ready for report generation" icon={FileCheck2} tone="mint" />
      </div>
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Recent student reports" description="Latest generated and reviewed report cards">
          {recent.length ? <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Student</th><th className="pb-3">Class</th><th className="pb-3">Session / term</th><th className="pb-3">Status</th></tr></thead><tbody>{recent.map((r) => <tr key={r.id} className="border-t border-white/[.06]"><td className="py-3 pr-3">{r.enrollment.student.lastName}, {r.enrollment.student.firstName}</td><td className="py-3 pr-3 text-zinc-400">{r.enrollment.schoolClass.name}</td><td className="py-3 pr-3 text-zinc-400">{r.term.session.name} · {r.term.number.toLowerCase()}</td><td className="py-3"><StatusPill status={r.status} /></td></tr>)}</tbody></table></div> : <EmptyState title="No reports generated yet" description="Reports appear here after all subject score sheets are submitted and reports are generated." />}
        </Panel>
        <Panel title="Result operations" description="Current processing workload"><div className="space-y-5"><div className="flex items-center justify-between"><div><p className="text-sm">Submitted score sheets</p><p className="text-xs text-zinc-500">Awaiting report generation</p></div><span className="text-xl font-semibold">{submitted}</span></div><div className="h-px bg-white/[.07]" /><div className="flex items-center justify-between"><div><p className="text-sm">Approved reports</p><p className="text-xs text-zinc-500">Ready for publication</p></div><span className="text-xl font-semibold">{approved}</span></div></div></Panel>
      </div>
    </>;
  }

  if (section === "teacher") {
    const teacher = await prisma.teacher.findUnique({ where: { userId: user.id }, include: { assignments: { include: { classSubject: { include: { schoolClass: true, subject: true } }, term: { include: { session: true } }, resultSheet: true } } } });
    const assignments = teacher?.assignments ?? [];
    return <>
      <PageHeading title="Teacher workspace" description="Your assigned classes, subjects and score-entry workload." />
      <div className="grid gap-4 sm:grid-cols-3"><StatCard label="Assignments" value={assignments.length} detail="Current teaching assignments" icon={BookOpen} tone="blue" /><StatCard label="Draft sheets" value={assignments.filter((a) => !a.resultSheet || a.resultSheet.status === "DRAFT" || a.resultSheet.status === "RETURNED").length} detail="Scores still being entered" icon={ClipboardList} tone="yellow" /><StatCard label="Submitted sheets" value={assignments.filter((a) => a.resultSheet?.status === "SUBMITTED").length} detail="Sent for report processing" icon={CheckCircle2} tone="mint" /></div>
      <div className="mt-6"><Panel title="Your assignments" description="Current class and subject responsibilities">{assignments.length ? <div className="space-y-3">{assignments.map((a) => <div key={a.id} className="flex flex-col justify-between gap-3 rounded-xl border border-white/[.07] p-4 sm:flex-row sm:items-center"><div><p className="text-sm font-medium">{a.classSubject.subject.name} · {a.classSubject.schoolClass.name}</p><p className="mt-1 text-xs text-zinc-500">{a.term.session.name} · {a.term.number.toLowerCase()}</p></div><StatusPill status={a.resultSheet?.status ?? "DRAFT"} /></div>)}</div> : <EmptyState title="No teaching assignments" description="An administrator must assign classes and subjects to your teacher profile." />}</Panel></div>
    </>;
  }

  if (section === "management") {
    const [pending, approved, returned, published] = await Promise.all([
      prisma.studentReport.count({ where: { status: "READY_FOR_REVIEW" } }),
      prisma.studentReport.count({ where: { status: "APPROVED" } }),
      prisma.studentReport.count({ where: { status: "RETURNED" } }),
      prisma.studentReport.count({ where: { status: "PUBLISHED" } }),
    ]);
    return <>
      <PageHeading title="Management review" description="Review individual student report cards, approve them and publish cleared results." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Awaiting review" value={pending} detail="Reports requiring a decision" icon={FileCheck2} tone="yellow" /><StatCard label="Approved" value={approved} detail="Cleared by management" icon={CheckCircle2} tone="mint" /><StatCard label="Returned" value={returned} detail="Sent back for correction" icon={RotateCcw} tone="lilac" /><StatCard label="Published" value={published} detail="Visible in the student portal" icon={FileText} tone="blue" /></div>
      <div className="mt-6"><Link className="inline-flex rounded-xl bg-[#d9d6ff] px-4 py-2.5 text-xs font-semibold text-[#171525]" href="/approvals">Open individual report review queue</Link></div>
    </>;
  }

  if (section === "students") {
    const [rows, classChoices] = await Promise.all([
      prisma.student.findMany({ where: { isActive: true }, take: 200, orderBy: { lastName: "asc" }, include: { enrollments: { where: { session: { isActive: true } }, include: { schoolClass: true, session: true } }, portalAccess: true } }),
      user.role === "ADMIN" ? prisma.schoolClass.findMany({ orderBy: { level: "asc" }, select: { id: true, name: true } }) : Promise.resolve([]),
    ]);
    return <><PageHeading title="Students" description="Student records, current session enrolments and parent portal access." />{user.role === "ADMIN" && <AdminForms section="students" />}<Panel title="Student directory" description={rows.length + " active records"}>
      {rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Admission no.</th><th className="pb-3">Student</th><th className="pb-3">Class</th><th className="pb-3">Session</th><th className="pb-3">Portal</th>{user.role === "ADMIN" && <><th className="pb-3">Access PIN</th><th className="pb-3">Manage</th></>}</tr></thead><tbody>{rows.map((s) => <tr key={s.id} className="border-t border-white/[.06]"><td className="py-3 text-zinc-400">{s.admissionNo}</td><td className="py-3">{s.lastName}, {s.firstName} {s.middleName ?? ""}</td><td className="py-3 text-zinc-400">{s.enrollments[0]?.schoolClass.name ?? "Not enrolled"}</td><td className="py-3 text-zinc-400">{s.enrollments[0]?.session.name ?? "—"}</td><td className="py-3">{s.portalAccess?.isActive ? "Enabled" : "Disabled"}</td>{user.role === "ADMIN" && <><td className="py-3"><StudentPinAction studentId={s.id} /></td><td className="py-3"><div className="space-y-2"><InlineRecordEditor endpoint={"/api/students/" + s.id} fields={[{ name: "admissionNo", label: "Admission number", value: s.admissionNo }, { name: "firstName", label: "First name", value: s.firstName }, { name: "middleName", label: "Middle name", value: s.middleName }, { name: "lastName", label: "Surname", value: s.lastName }]} allowDelete deleteLabel="Deactivate" />{s.enrollments[0] && <InlineRecordEditor endpoint={"/api/enrollments/" + s.enrollments[0].id} title="Move class" fields={[{ name: "classId", label: "New class", type: "select", value: s.enrollments[0].classId, options: classChoices.map((item) => ({ id: item.id, label: item.name })) }]} allowDelete deleteLabel="Remove enrolment" />}</div></td></>}</tr>)}</tbody></table></div> : <EmptyState title="No students found" description="Register students and create their academic session enrolments." />}
    </Panel></>;
  }

  if (section === "classes") {
    const rows = await prisma.schoolClass.findMany({ orderBy: { level: "asc" }, include: { _count: { select: { enrollments: true, subjects: true } }, subjects: { include: { subject: true } } } });
    return <><PageHeading title="Classes" description="Academic groups, enrolled students and the subjects offered in each class." />{user.role === "ADMIN" && <AdminForms section="classes" />}<Panel title="Class structure">{rows.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map((c) => <div key={c.id} className="rounded-xl border border-white/[.07] p-4"><p className="text-lg font-semibold">{c.name}</p><p className="mt-1 text-xs text-zinc-500">Level {c.level}</p><div className="mt-4 flex justify-between text-xs text-zinc-400"><span>{c._count.enrollments} enrolments</span><span>{c._count.subjects} subjects</span></div><p className="mt-3 text-xs leading-6 text-zinc-500">{c.subjects.map((x) => x.subject.name).join(" · ") || "No subjects added"}</p>{user.role === "ADMIN" && <div className="mt-3"><InlineRecordEditor endpoint={"/api/classes/" + c.id} fields={[{ name: "name", label: "Class name", value: c.name }, { name: "level", label: "Level", type: "number", value: c.level }]} allowDelete /></div>}</div>)}</div> : <EmptyState title="No classes configured" description="Create classes before enrolling students." />}</Panel></>;
  }

  if (section === "subjects") {
    const rows = await prisma.subject.findMany({ orderBy: { name: "asc" }, include: { classes: { include: { schoolClass: true } } } });
    return <><PageHeading title="Subjects" description="School subject catalogue and the classes in which each subject is taught." />{user.role === "ADMIN" && <AdminForms section="subjects" />}<Panel title="Subject catalogue">{rows.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map((s) => <div key={s.id} className="rounded-xl border border-white/[.07] p-4"><p className="font-medium">{s.name}</p><p className="mt-1 text-xs text-zinc-500">{s.code}</p><p className="mt-4 text-xs text-zinc-400">{s.classes.map((c) => c.schoolClass.name).join(", ") || "Not assigned to a class"}</p>{user.role === "ADMIN" && <div className="mt-3"><InlineRecordEditor endpoint={"/api/subjects/" + s.id} fields={[{ name: "name", label: "Subject name", value: s.name }, { name: "code", label: "Subject code", value: s.code }]} allowDelete /></div>}</div>)}</div> : <EmptyState title="No subjects configured" description="Create subjects and associate them with classes." />}</Panel></>;
  }

  if (section === "teachers") {
    const rows = await prisma.teacher.findMany({ include: { user: true, _count: { select: { assignments: true } } }, orderBy: { user: { name: "asc" } } });
    return <><PageHeading title="Teachers" description="Teaching staff accounts and academic assignment workload." />{user.role === "ADMIN" && <AdminForms section="teachers" />}<Panel title="Teaching staff">{rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[540px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Staff no.</th><th className="pb-3">Name</th><th className="pb-3">Email</th><th className="pb-3">Assignments</th><th className="pb-3">Account</th>{user.role === "ADMIN" && <th className="pb-3">Manage</th>}</tr></thead><tbody>{rows.map((t) => <tr key={t.id} className="border-t border-white/[.06]"><td className="py-3 text-zinc-400">{t.staffNumber}</td><td className="py-3">{t.user.name}</td><td className="py-3 text-zinc-400">{t.user.email}</td><td className="py-3">{t._count.assignments}</td><td className="py-3">{t.user.isActive ? "Active" : "Inactive"}</td>{user.role === "ADMIN" && <td className="py-3"><InlineRecordEditor endpoint={"/api/teachers/" + t.id} fields={[{ name: "name", label: "Name", value: t.user.name }, { name: "email", label: "Email", type: "email", value: t.user.email }, { name: "staffNumber", label: "Staff number", value: t.staffNumber }, { name: "initialPassword", label: "Reset password (optional, 10+ chars)", type: "password" }]} allowDelete deleteLabel="Deactivate" /></td>}</tr>)}</tbody></table></div> : <EmptyState title="No teachers registered" description="Create teacher accounts and assign their academic responsibilities." />}</Panel></>;
  }

  if (section === "sessions") {
    const [rows, assignments, teachers] = await Promise.all([
      prisma.academicSession.findMany({ orderBy: { startDate: "desc" }, include: { terms: { orderBy: { number: "asc" } }, _count: { select: { enrollments: true } } } }),
      prisma.teacherAssignment.findMany({ include: { teacher: { include: { user: true } }, classSubject: { include: { schoolClass: true, subject: true } }, term: { include: { session: true } } }, orderBy: [{ term: { session: { startDate: "desc" } } }, { classSubject: { schoolClass: { level: "asc" } } }] }),
      user.role === "ADMIN" ? prisma.teacher.findMany({ where: { user: { isActive: true } }, include: { user: true }, orderBy: { user: { name: "asc" } } }) : Promise.resolve([]),
    ]);
    return <><PageHeading title="Sessions & terms" description="Academic calendar, term resumption dates and teaching assignments." />{user.role === "ADMIN" && <AdminForms section="sessions" />}<Panel title="Academic sessions" description={assignments.length + " teacher-subject assignments configured"}>{rows.length ? <div className="space-y-4">{rows.map((s) => <div key={s.id} className="rounded-xl border border-white/[.07] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{s.name} {s.isActive && <span className="ml-2 rounded-full bg-emerald-400/10 px-2 py-1 text-[10px] text-emerald-300">Active</span>}</p><p className="text-xs text-zinc-500">{s._count.enrollments} student enrolments</p></div>{user.role === "ADMIN" && <div className="mt-3"><InlineRecordEditor endpoint={"/api/sessions/" + s.id} fields={[{ name: "name", label: "Session name", value: s.name }, { name: "startDate", label: "Start date", type: "date", value: s.startDate.toISOString().slice(0, 10) }, { name: "endDate", label: "End date", type: "date", value: s.endDate.toISOString().slice(0, 10) }, { name: "isActive", label: "Make this the active session", type: "checkbox", value: s.isActive }]} /></div>}<div className="mt-3 grid gap-2 sm:grid-cols-3">{s.terms.map((term) => <div key={term.id} className="rounded-lg bg-white/[.03] p-3"><p className="text-xs font-medium">{term.number.toLowerCase()} term</p><p className="mt-1 text-[11px] text-zinc-500">Resumption: {term.resumptionDate ? term.resumptionDate.toLocaleDateString() : "Not configured"}</p>{user.role === "ADMIN" && <div className="mt-2"><InlineRecordEditor endpoint={"/api/terms/" + term.id} title="Edit date" fields={[{ name: "resumptionDate", label: "Resumption date", type: "date", value: term.resumptionDate ? term.resumptionDate.toISOString().slice(0, 10) : "" }]} /></div>}</div>)}</div></div>)}</div> : <EmptyState title="No academic sessions" description="Create an academic session and configure all three term resumption dates." />}</Panel><Panel title="Teacher assignments" description="Reassign an existing class subject where required">{assignments.length ? <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Class / subject</th><th className="pb-3">Term</th><th className="pb-3">Teacher</th>{user.role === "ADMIN" && <th className="pb-3">Manage</th>}</tr></thead><tbody>{assignments.map((assignment) => <tr key={assignment.id} className="border-t border-white/[.06]"><td className="py-3">{assignment.classSubject.schoolClass.name} · {assignment.classSubject.subject.name}</td><td className="py-3 text-zinc-400">{assignment.term.session.name} · {assignment.term.number.toLowerCase()}</td><td className="py-3">{assignment.teacher.user.name}</td>{user.role === "ADMIN" && <td className="py-3"><InlineRecordEditor endpoint={"/api/assignments/" + assignment.id} fields={[{ name: "teacherId", label: "Assigned teacher", type: "select", value: assignment.teacherId, options: teachers.map((teacher) => ({ id: teacher.id, label: teacher.user.name + " · " + teacher.staffNumber })) }]} allowDelete deleteLabel="Remove assignment" /></td>}</tr>)}</tbody></table></div> : <EmptyState title="No assignments yet" description="Assign teachers to class subjects and academic terms." />}</Panel></>;
  }

  if (section === "scores") {
    const rows = await prisma.resultSheet.findMany({
      where: user.role === "TEACHER" ? { assignment: { teacher: { userId: user.id } } } : {},
      take: 150,
      orderBy: { updatedAt: "desc" },
      include: {
        assignment: {
          include: {
            classSubject: { include: { schoolClass: true, subject: true } },
            teacher: { include: { user: { select: { name: true } } } },
            term: { include: { session: true } },
          },
        },
      },
    });
    const returnedReports = await prisma.studentReport.findMany({
      where: {
        status: "RETURNED",
        enrollment: {
          classId: { in: [...new Set(rows.map((row) => row.assignment.classSubject.classId))] },
        },
      },
      select: { termId: true, enrollment: { select: { classId: true } } },
    });
    const returnedKeys = new Set(returnedReports.map((report) => report.termId + ":" + report.enrollment.classId));
    const sheets = rows.map((sheet) => ({
      id: sheet.id,
      status: sheet.status === "SUBMITTED" && returnedKeys.has(sheet.assignment.termId + ":" + sheet.assignment.classSubject.classId)
        ? "RETURNED"
        : sheet.status,
      title: sheet.assignment.classSubject.schoolClass.name + " · " +
        sheet.assignment.classSubject.subject.name + " · " +
        sheet.assignment.term.session.name + " " + sheet.assignment.term.number.toLowerCase(),
    }));
    return <>
      <PageHeading title="Score entry" description="Enter and submit the three fixed assessment components for each assigned subject." />
      <Panel title="Result sheets" description={rows.length + " sheets available"}>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="text-zinc-500">
                <tr><th className="pb-3">Class / subject</th><th className="pb-3">Teacher</th><th className="pb-3">Session / term</th><th className="pb-3">Status</th></tr>
              </thead>
              <tbody>
                {rows.map((sheet) => (
                  <tr key={sheet.id} className="border-t border-white/[.06]">
                    <td className="py-3">{sheet.assignment.classSubject.schoolClass.name} · {sheet.assignment.classSubject.subject.name}</td>
                    <td className="py-3 text-zinc-400">{sheet.assignment.teacher.user.name}</td>
                    <td className="py-3 text-zinc-400">{sheet.assignment.term.session.name} · {sheet.assignment.term.number.toLowerCase()}</td>
                    <td className="py-3"><StatusPill status={sheets.find((item) => item.id === sheet.id)?.status ?? sheet.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No result sheets assigned" description="An administrator must assign a teacher to a class subject and term." />
        )}
      </Panel>
      <ScoreEntry sheets={sheets} />
    </>;
  }

  if (section === "approvals") {
    const [candidateRows, teacherAssignments] = await Promise.all([
      prisma.studentReport.findMany({ where: { status: { in: ["READY_FOR_REVIEW", "RETURNED"] } }, take: 150, orderBy: { updatedAt: "asc" }, include: { enrollment: { include: { student: true, schoolClass: true } }, term: { include: { session: true } }, approvals: { orderBy: { createdAt: "desc" }, take: 1 }, _count: { select: { subjects: true } } } }),
      user.role === "TEACHER" ? prisma.teacherAssignment.findMany({ where: { teacher: { userId: user.id } }, select: { termId: true, classSubject: { select: { classId: true } } } }) : Promise.resolve([]),
    ]);
    const rows = user.role === "TEACHER" ? candidateRows.filter((report) => teacherAssignments.some((assignment) => assignment.termId === report.termId && assignment.classSubject.classId === report.enrollment.classId)) : candidateRows;
    return <><PageHeading title="Result approvals" description="Management reviews each student's complete report card individually before publication." /><Panel title="Approval queue" description={rows.length + " reports require attention"}>{rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Student</th><th className="pb-3">Class</th><th className="pb-3">Session / term</th><th className="pb-3">Subjects</th><th className="pb-3">Average</th><th className="pb-3">Status</th><th className="pb-3">Comments / decision</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id} className="border-t border-white/[.06] align-top"><td className="py-3"><Link href={"/approvals/" + r.id} className="font-medium text-violet-200 underline-offset-4 hover:underline">{r.enrollment.student.lastName}, {r.enrollment.student.firstName}</Link></td><td className="py-3 text-zinc-400">{r.enrollment.schoolClass.name}</td><td className="py-3 text-zinc-400">{r.term.session.name} · {r.term.number.toLowerCase()}</td><td className="py-3">{r._count.subjects}</td><td className="py-3">{Number(r.average).toFixed(1)}%</td><td className="py-3"><StatusPill status={r.status} /></td><td className="py-3"><div className="space-y-3">{r.status === "RETURNED" && r.approvals[0]?.comment && <p className="max-w-64 text-[10px] text-rose-300">Return reason: {r.approvals[0].comment}</p>}{user.role === "TEACHER" && r.status === "RETURNED" && <p className="max-w-64 text-[10px] text-amber-200">Correct this student’s scores under Score entry. Ask an administrator to regenerate the class report pack afterwards.</p>}<ReportCommentEditor reportId={r.id} role={user.role} initialTeacherComment={r.teacherComment} initialPrincipalComment={r.principalComment} />{user.role !== "TEACHER" && <ReviewActions reportId={r.id} />}</div></td></tr>)}</tbody></table></div> : <EmptyState title="Nothing awaiting review" description="Reports appear here once all required subject score sheets have been submitted and generated." />}</Panel></>;
  }

  if (section === "results") {
    const rows = await prisma.studentReport.findMany({ where: { status: { in: ["APPROVED", "PUBLISHED"] } }, take: 200, orderBy: { updatedAt: "desc" }, include: { enrollment: { include: { student: true, schoolClass: true } }, term: { include: { session: true } }, _count: { select: { subjects: true } } } });
    return <><PageHeading title="Report cards" description="Approved reports can be published to the admission-number and PIN portal." />{user.role === "ADMIN" && <GenerateReports />}<Panel title="Finalized reports" description={rows.length + " approved or published reports"}>{rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Student</th><th className="pb-3">Class</th><th className="pb-3">Session / term</th><th className="pb-3">Subjects</th><th className="pb-3">Average</th><th className="pb-3">Position</th><th className="pb-3">Status</th><th className="pb-3">Portal</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id} className="border-t border-white/[.06]"><td className="py-3">{r.enrollment.student.lastName}, {r.enrollment.student.firstName}</td><td className="py-3 text-zinc-400">{r.enrollment.schoolClass.name}</td><td className="py-3 text-zinc-400">{r.term.session.name} · {r.term.number.toLowerCase()}</td><td className="py-3">{r._count.subjects}</td><td className="py-3">{Number(r.average).toFixed(1)}%</td><td className="py-3">{r.position ?? "—"}</td><td className="py-3"><StatusPill status={r.status} /></td><td className="py-3">{r.status === "APPROVED" ? <PublishAction reportId={r.id} /> : "Visible"}</td></tr>)}</tbody></table></div> : <EmptyState title="No finalized report cards" description="Generate reports after all subject sheets have been submitted, then approve them before publication." />}</Panel></>;
  }

  if (section === "settings") {
    return <><PageHeading title="System settings" description="School identity, printable report configuration and academic rules." /><AdminForms section="settings" /><Panel title="Fixed academic rules"><div className="grid gap-3 text-sm sm:grid-cols-2"><div className="rounded-xl border border-white/[.07] p-4"><p className="font-medium">Assessment components</p><p className="mt-2 text-xs text-zinc-500">1st Test: 20 marks · 2nd Test: 20 marks · Examination: 60 marks · Total: 100</p></div><div className="rounded-xl border border-white/[.07] p-4"><p className="font-medium">Grading scale</p><p className="mt-2 text-xs leading-6 text-zinc-500">A: 80–100 Excellent<br />B: 60–79 Very Good<br />C: 50–59 Good<br />D: 40–49 Pass<br />F: below 40 Fail</p></div><div className="rounded-xl border border-white/[.07] p-4"><p className="font-medium">Approval workflow</p><p className="mt-2 text-xs text-zinc-500">Reports are approved individually and published separately. Only published reports appear in the student portal.</p></div><div className="rounded-xl border border-white/[.07] p-4"><p className="font-medium">Class ranking</p><p className="mt-2 text-xs text-zinc-500">Competition ranking within each class, based on overall average.</p></div></div></Panel></>;
  }
  notFound();
}
