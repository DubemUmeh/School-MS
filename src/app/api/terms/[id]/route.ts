import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    if (typeof body.resumptionDate !== "string" || Number.isNaN(new Date(body.resumptionDate).getTime())) return NextResponse.json({ error: "A valid resumption date is required." }, { status: 400 });
    const published = await prisma.studentReport.count({ where: { termId: id, status: "PUBLISHED" } });
    if (published) return NextResponse.json({ error: "This term already has published reports. Its resumption date is locked to preserve report history." }, { status: 409 });
    const term = await prisma.term.update({ where: { id }, data: { resumptionDate: new Date(body.resumptionDate) } });
    await prisma.auditLog.create({ data: { userId: user.id, action: "UPDATE_TERM_RESUMPTION_DATE", entity: "Term", entityId: id } });
    return NextResponse.json({ success: true, term });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update term." }, { status: 400 });
  }
}
