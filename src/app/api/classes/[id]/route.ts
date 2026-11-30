import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.schoolClass.findUnique({ where: { id } });
      if (!current) throw new Error("Class not found.");
      if (Array.isArray(body.subjectIds)) {
        const rawSubjectIds = body.subjectIds as unknown[];
        const subjectIds: string[] = [...new Set<string>(rawSubjectIds.filter((value): value is string => typeof value === "string"))];
        await tx.classSubject.deleteMany({ where: { classId: id, subjectId: { notIn: subjectIds } } });
        for (const subjectId of subjectIds) await tx.classSubject.upsert({
          where: { classId_subjectId: { classId: id, subjectId } },
          update: {},
          create: { classId: id, subjectId },
        });
      }
      return tx.schoolClass.update({ where: { id }, data: {
        ...(typeof body.name === "string" ? { name: body.name.trim() } : {}),
        ...(body.level !== undefined ? { level: Number(body.level) } : {}),
      }, include: { subjects: { include: { subject: true } } } });
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "UPDATE_CLASS", entity: "SchoolClass", entityId: id } });
    return NextResponse.json({ success: true, schoolClass: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update class." }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const [enrollments, assignments] = await Promise.all([
      prisma.enrollment.count({ where: { classId: id } }),
      prisma.teacherAssignment.count({ where: { classSubject: { classId: id } } }),
    ]);
    if (enrollments || assignments) return NextResponse.json({ error: "This class has enrolments or teaching assignments. Deactivate or move those records before deletion." }, { status: 409 });
    await prisma.schoolClass.delete({ where: { id } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "DELETE_CLASS", entity: "SchoolClass", entityId: id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to delete class." }, { status: 400 });
  }
}
