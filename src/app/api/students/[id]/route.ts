import { NextResponse } from "next/server";
import { Gender } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const student = await prisma.$transaction(async (tx) => {
      const updated = await tx.student.update({
        where: { id },
        data: {
          ...(typeof body.admissionNo === "string" ? { admissionNo: body.admissionNo.trim() } : {}),
          ...(typeof body.firstName === "string" ? { firstName: body.firstName.trim() } : {}),
          ...(typeof body.middleName === "string" ? { middleName: body.middleName.trim() || null } : {}),
          ...(typeof body.lastName === "string" ? { lastName: body.lastName.trim() } : {}),
          ...(Object.values(Gender).includes(body.gender) ? { gender: body.gender } : {}),
          ...(body.dateOfBirth ? { dateOfBirth: new Date(body.dateOfBirth) } : {}),
          ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        },
      });
      await tx.auditLog.create({ data: { userId: user.id, action: "UPDATE_STUDENT", entity: "Student", entityId: id } });
      return updated;
    });
    return NextResponse.json({ success: true, student });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update student." }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  const { id } = await params;
  await prisma.student.update({ where: { id }, data: { isActive: false } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "DEACTIVATE_STUDENT", entity: "Student", entityId: id } });
  return NextResponse.json({ success: true });
}
