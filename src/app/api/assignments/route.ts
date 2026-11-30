import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ASSESSMENT_COMPONENTS } from "@/lib/grading";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const where = user.role === "TEACHER" ? { teacher: { userId: user.id } } : {};
  const assignments = await prisma.teacherAssignment.findMany({
    where,
    include: { teacher: { include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } } }, classSubject: { include: { schoolClass: true, subject: true } }, term: { include: { session: true } }, resultSheet: { include: { assessments: true } } },
    orderBy: [{ term: { session: { startDate: "desc" } } }, { classSubject: { schoolClass: { level: "asc" } } }],
  });
  return NextResponse.json({ assignments });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    if (!body.teacherId || !body.classSubjectId || !body.termId) return NextResponse.json({ error: "Teacher, class subject and term are required." }, { status: 400 });
    const classSubject = await prisma.classSubject.findUnique({ where: { id: body.classSubjectId } });
    const term = await prisma.term.findUnique({ where: { id: body.termId } });
    if (!classSubject || !term) return NextResponse.json({ error: "The selected class subject or term does not exist." }, { status: 404 });
    const assignment = await prisma.teacherAssignment.create({
      data: {
        teacherId: body.teacherId,
        classSubjectId: body.classSubjectId,
        termId: body.termId,
        resultSheet: { create: { assessments: { create: ASSESSMENT_COMPONENTS.map((component) => ({ name: component.name, type: component.type, maxScore: new Prisma.Decimal(component.maxScore), position: component.position })) } } },
      },
      include: { resultSheet: { include: { assessments: true } }, teacher: { include: { user: true } }, classSubject: { include: { schoolClass: true, subject: true } }, term: true },
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "CREATE_TEACHER_ASSIGNMENT", entity: "TeacherAssignment", entityId: assignment.id } });
    return NextResponse.json({ success: true, assignment }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create assignment.";
    return NextResponse.json({ error: message.includes("Unique constraint") ? "This class subject already has a teacher assignment for the selected term." : message }, { status: 400 });
  }
}
