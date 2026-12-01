import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "MANAGEMENT")) return NextResponse.json({ error: "Administrator or management access required." }, { status: user ? 403 : 401 });
  const teachers = await prisma.teacher.findMany({ include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } }, assignments: { include: { classSubject: { include: { schoolClass: true, subject: true } }, term: { include: { session: true } } } } }, orderBy: { user: { name: "asc" } } });
  return NextResponse.json({ teachers });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const staffNumber = typeof body.staffNumber === "string" ? body.staffNumber.trim() : "";
    const password = typeof body.initialPassword === "string" ? body.initialPassword : "";
    if (!name || !email || !staffNumber || password.length < 10) return NextResponse.json({ error: "Name, email, staff number and an initial password of at least 10 characters are required." }, { status: 400 });
    const passwordHash = await bcrypt.hash(password, 12);
    const teacher = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({ data: { name, email, passwordHash, role: "TEACHER" } });
      const createdTeacher = await tx.teacher.create({ data: { staffNumber, userId: createdUser.id }, include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } } });
      await tx.auditLog.create({ data: { userId: user.id, action: "CREATE_TEACHER", entity: "Teacher", entityId: createdTeacher.id } });
      return createdTeacher;
    });
    return NextResponse.json({ success: true, teacher }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create teacher.";
    return NextResponse.json({ error: message.includes("Unique constraint") ? "Email or staff number already exists." : message }, { status: 400 });
  }
}
