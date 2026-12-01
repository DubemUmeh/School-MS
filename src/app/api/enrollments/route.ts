import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  const enrollments = await prisma.enrollment.findMany({ include: { student: true, schoolClass: true, session: true }, orderBy: [{ session: { startDate: "desc" } }, { student: { lastName: "asc" } }] });
  return NextResponse.json({ enrollments });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    if (typeof body.studentId !== "string" || typeof body.classId !== "string" || typeof body.sessionId !== "string") return NextResponse.json({ error: "Student, class and academic session are required." }, { status: 400 });
    const enrollment = await prisma.enrollment.create({ data: { studentId: body.studentId, classId: body.classId, sessionId: body.sessionId }, include: { student: true, schoolClass: true, session: true } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "CREATE_ENROLLMENT", entity: "Enrollment", entityId: enrollment.id } });
    return NextResponse.json({ success: true, enrollment }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create enrolment.";
    return NextResponse.json({ error: message.includes("Unique constraint") ? "This student already has an enrolment for the selected academic session." : message }, { status: 400 });
  }
}
