import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { randomInt } from "node:crypto";
import { Gender } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const students = await prisma.student.findMany({
    where: { isActive: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: { enrollments: { where: { session: { isActive: true } }, include: { schoolClass: true, session: true } } },
  });
  return NextResponse.json({ students });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    const admissionNo = typeof body.admissionNo === "string" ? body.admissionNo.trim() : "";
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    if (!admissionNo || !firstName || !lastName) return NextResponse.json({ error: "Admission number, first name and surname are required." }, { status: 400 });
    if (Boolean(body.classId) !== Boolean(body.sessionId)) return NextResponse.json({ error: "Select both a class and an academic session, or leave both blank." }, { status: 400 });
    const pin = String(randomInt(100000, 1000000));
    const pinHash = await bcrypt.hash(pin, 12);
    const student = await prisma.$transaction(async (tx) => {
      const created = await tx.student.create({
        data: {
          admissionNo,
          firstName,
          middleName: typeof body.middleName === "string" && body.middleName.trim() ? body.middleName.trim() : null,
          lastName,
          gender: Object.values(Gender).includes(body.gender) ? body.gender : null,
          dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
        },
      });
      await tx.studentAccess.create({ data: { studentId: created.id, pinHash } });
      if (body.classId && body.sessionId) await tx.enrollment.create({ data: { studentId: created.id, classId: body.classId, sessionId: body.sessionId } });
      await tx.auditLog.create({ data: { userId: user.id, action: "CREATE_STUDENT", entity: "Student", entityId: created.id } });
      return created;
    });
    return NextResponse.json({ success: true, student, temporaryPin: pin }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create student.";
    return NextResponse.json({ error: message.includes("Unique constraint") ? "Admission number already exists." : message }, { status: 400 });
  }
}
