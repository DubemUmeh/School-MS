import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const profile = await prisma.schoolProfile.upsert({ where: { id: "default" }, update: {}, create: {} });
  return NextResponse.json({ profile });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    const profile = await prisma.schoolProfile.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        schoolName: typeof body.schoolName === "string" ? body.schoolName.trim() : "School Name",
        reportTitle: typeof body.reportTitle === "string" ? body.reportTitle.trim() : "Termly Academic Report",
        logoUrl: typeof body.logoUrl === "string" ? body.logoUrl.trim() || null : null,
        address: typeof body.address === "string" ? body.address.trim() || null : null,
        phone: typeof body.phone === "string" ? body.phone.trim() || null : null,
        email: typeof body.email === "string" ? body.email.trim() || null : null,
        headteacherName: typeof body.headteacherName === "string" ? body.headteacherName.trim() || null : null,
      },
      update: {
        ...(typeof body.schoolName === "string" ? { schoolName: body.schoolName.trim() } : {}),
        ...(typeof body.reportTitle === "string" ? { reportTitle: body.reportTitle.trim() } : {}),
        ...(typeof body.logoUrl === "string" ? { logoUrl: body.logoUrl.trim() || null } : {}),
        ...(typeof body.address === "string" ? { address: body.address.trim() || null } : {}),
        ...(typeof body.phone === "string" ? { phone: body.phone.trim() || null } : {}),
        ...(typeof body.email === "string" ? { email: body.email.trim() || null } : {}),
        ...(typeof body.headteacherName === "string" ? { headteacherName: body.headteacherName.trim() || null } : {}),
      },
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "UPDATE_SCHOOL_PROFILE", entity: "SchoolProfile", entityId: "default" } });
    return NextResponse.json({ success: true, profile });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save school profile." }, { status: 400 });
  }
}
