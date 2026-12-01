import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    if (body.isActive === true) await prisma.academicSession.updateMany({ where: { isActive: true, id: { not: id } }, data: { isActive: false } });
    const session = await prisma.academicSession.update({ where: { id }, data: {
      ...(typeof body.name === "string" ? { name: body.name.trim() } : {}),
      ...(body.startDate ? { startDate: new Date(body.startDate) } : {}),
      ...(body.endDate ? { endDate: new Date(body.endDate) } : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
    } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "UPDATE_ACADEMIC_SESSION", entity: "AcademicSession", entityId: id } });
    return NextResponse.json({ success: true, session });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update academic session." }, { status: 400 });
  }
}
