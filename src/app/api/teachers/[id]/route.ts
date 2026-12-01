import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const teacher = await prisma.teacher.findUnique({ where: { id } });
    if (!teacher) return NextResponse.json({ error: "Teacher profile not found." }, { status: 404 });
    const userData: Record<string, unknown> = {};
    if (typeof body.name === "string") userData.name = body.name.trim();
    if (typeof body.email === "string") userData.email = body.email.trim().toLowerCase();
    if (typeof body.isActive === "boolean") userData.isActive = body.isActive;
    if (typeof body.initialPassword === "string" && body.initialPassword.length) {
      if (body.initialPassword.length < 10) return NextResponse.json({ error: "Password must be at least 10 characters." }, { status: 400 });
      userData.passwordHash = await bcrypt.hash(body.initialPassword, 12);
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (Object.keys(userData).length) await tx.user.update({ where: { id: teacher.userId }, data: userData });
      const profile = await tx.teacher.update({ where: { id }, data: typeof body.staffNumber === "string" ? { staffNumber: body.staffNumber.trim() } : {}, include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } } });
      await tx.auditLog.create({ data: { userId: user.id, action: "UPDATE_TEACHER", entity: "Teacher", entityId: id } });
      return profile;
    });
    return NextResponse.json({ success: true, teacher: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update teacher." }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  const { id } = await params;
  const teacher = await prisma.teacher.findUnique({ where: { id } });
  if (!teacher) return NextResponse.json({ error: "Teacher profile not found." }, { status: 404 });
  await prisma.user.update({ where: { id: teacher.userId }, data: { isActive: false } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "DEACTIVATE_TEACHER", entity: "Teacher", entityId: id } });
  return NextResponse.json({ success: true });
}
