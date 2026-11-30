import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const classes = await prisma.schoolClass.findMany({ orderBy: { level: "asc" }, include: { subjects: { include: { subject: true } }, _count: { select: { enrollments: true } } } });
  return NextResponse.json({ classes });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const level = Number(body.level);
    if (!name || !Number.isInteger(level) || level < 1) return NextResponse.json({ error: "A class name and positive level are required." }, { status: 400 });
    const subjectIds: string[] = Array.isArray(body.subjectIds) ? body.subjectIds.filter((id: unknown): id is string => typeof id === "string") : [];
    const schoolClass = await prisma.schoolClass.create({
      data: { name, level, subjects: { create: [...new Set(subjectIds)].map((subjectId) => ({ subject: { connect: { id: subjectId } } })) } },
      include: { subjects: { include: { subject: true } } },
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "CREATE_CLASS", entity: "SchoolClass", entityId: schoolClass.id } });
    return NextResponse.json({ success: true, schoolClass }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create class." }, { status: 400 });
  }
}
