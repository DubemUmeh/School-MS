import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const subject = await prisma.subject.update({ where: { id }, data: {
      ...(typeof body.name === "string" ? { name: body.name.trim() } : {}),
      ...(typeof body.code === "string" ? { code: body.code.trim().toUpperCase() } : {}),
    } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "UPDATE_SUBJECT", entity: "Subject", entityId: id } });
    return NextResponse.json({ success: true, subject });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update subject." }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const [assignments, results] = await Promise.all([
      prisma.teacherAssignment.count({ where: { classSubject: { subjectId: id } } }),
      prisma.subjectResult.count({ where: { subjectId: id } }),
    ]);
    if (assignments || results) return NextResponse.json({ error: "This subject is already used by assignments or report cards and cannot be deleted." }, { status: 409 });
    await prisma.subject.delete({ where: { id } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "DELETE_SUBJECT", entity: "Subject", entityId: id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to delete subject." }, { status: 400 });
  }
}
