import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    if (typeof body.classId !== "string") return NextResponse.json({ error: "A destination class is required." }, { status: 400 });
    const [scores, reports] = await Promise.all([
      prisma.score.count({ where: { enrollmentId: id } }),
      prisma.studentReport.count({ where: { enrollmentId: id } }),
    ]);
    if (scores || reports) return NextResponse.json({ error: "This enrolment has academic records. Keep its class history unchanged and create a new session enrolment instead." }, { status: 409 });
    const enrollment = await prisma.enrollment.update({ where: { id }, data: { classId: body.classId }, include: { student: true, schoolClass: true, session: true } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "MOVE_STUDENT_ENROLLMENT", entity: "Enrollment", entityId: id, details: { classId: body.classId } } });
    return NextResponse.json({ success: true, enrollment });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update enrolment." }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const [scores, reports] = await Promise.all([
      prisma.score.count({ where: { enrollmentId: id } }),
      prisma.studentReport.count({ where: { enrollmentId: id } }),
    ]);
    if (scores || reports) return NextResponse.json({ error: "This enrolment has scores or reports and cannot be removed. Keep it for academic history." }, { status: 409 });
    await prisma.enrollment.delete({ where: { id } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "DELETE_ENROLLMENT", entity: "Enrollment", entityId: id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to remove enrolment." }, { status: 400 });
  }
}
