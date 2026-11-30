import { NextResponse } from "next/server";
import { TermNumber } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const sessions = await prisma.academicSession.findMany({ orderBy: { startDate: "desc" }, include: { terms: { orderBy: { number: "asc" } }, _count: { select: { enrollments: true } } } });
  return NextResponse.json({ sessions });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (!name || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate >= endDate) return NextResponse.json({ error: "Provide a session name and a valid start/end date range." }, { status: 400 });
    const terms = [
      { number: TermNumber.FIRST, date: body.firstResumptionDate },
      { number: TermNumber.SECOND, date: body.secondResumptionDate },
      { number: TermNumber.THIRD, date: body.thirdResumptionDate },
    ];
    if (terms.some((term) => !term.date || Number.isNaN(new Date(term.date).getTime()))) return NextResponse.json({ error: "A resumption date is required for each of the three terms." }, { status: 400 });
    const session = await prisma.$transaction(async (tx) => {
      if (body.isActive !== false) await tx.academicSession.updateMany({ where: { isActive: true }, data: { isActive: false } });
      const created = await tx.academicSession.create({
        data: { name, startDate, endDate, isActive: body.isActive !== false, terms: { create: terms.map((term) => ({ number: term.number, resumptionDate: new Date(term.date) })) } },
        include: { terms: true },
      });
      await tx.auditLog.create({ data: { userId: user.id, action: "CREATE_ACADEMIC_SESSION", entity: "AcademicSession", entityId: created.id } });
      return created;
    });
    return NextResponse.json({ success: true, session }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create academic session." }, { status: 400 });
  }
}
