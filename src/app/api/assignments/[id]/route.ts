import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    if (typeof body.teacherId !== "string") return NextResponse.json({ error: "Select a teacher to assign." }, { status: 400 });
    const assignment = await prisma.teacherAssignment.update({ where: { id }, data: { teacherId: body.teacherId }, include: { teacher: { include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } } }, classSubject: { include: { schoolClass: true, subject: true } }, term: true } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "REASSIGN_TEACHER", entity: "TeacherAssignment", entityId: id } });
    return NextResponse.json({ success: true, assignment });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update assignment." }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const assignment = await prisma.teacherAssignment.findUnique({ where: { id }, include: { resultSheet: { include: { scores: true } } } });
    if (!assignment) return NextResponse.json({ error: "Assignment not found." }, { status: 404 });
    if (assignment.resultSheet?.scores.length || assignment.resultSheet?.status === "SUBMITTED" || assignment.resultSheet?.status === "LOCKED") return NextResponse.json({ error: "An assignment with submitted or entered scores cannot be deleted." }, { status: 409 });
    await prisma.teacherAssignment.delete({ where: { id } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "DELETE_TEACHER_ASSIGNMENT", entity: "TeacherAssignment", entityId: id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to delete assignment." }, { status: 400 });
  }
}
