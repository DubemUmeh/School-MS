import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const report = await prisma.studentReport.findUnique({ where: { id }, include: { enrollment: true, term: true } });
    if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });
    if (report.status === "PUBLISHED" || report.status === "APPROVED") return NextResponse.json({ error: "Comments are locked after approval." }, { status: 409 });
    const data: { teacherComment?: string | null; principalComment?: string | null } = {};
    if (typeof body.teacherComment === "string" && (user.role === "ADMIN" || user.role === "TEACHER")) {
      if (user.role === "TEACHER") {
        const assigned = await prisma.teacherAssignment.count({ where: { teacher: { userId: user.id }, termId: report.termId, classSubject: { classId: report.enrollment.classId } } });
        if (!assigned) return NextResponse.json({ error: "You are not assigned to this student's class for the selected term." }, { status: 403 });
      }
      data.teacherComment = body.teacherComment.trim() || null;
    }
    if (typeof body.principalComment === "string" && (user.role === "ADMIN" || user.role === "MANAGEMENT")) data.principalComment = body.principalComment.trim() || null;
    if (!Object.keys(data).length) return NextResponse.json({ error: "You do not have permission to edit these comments." }, { status: 403 });
    const updated = await prisma.studentReport.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { userId: user.id, action: "UPDATE_REPORT_COMMENTS", entity: "StudentReport", entityId: id } });
    return NextResponse.json({ success: true, report: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update comments." }, { status: 400 });
  }
}
