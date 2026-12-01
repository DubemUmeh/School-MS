import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const subjects = await prisma.subject.findMany({ orderBy: { name: "asc" }, include: { classes: { include: { schoolClass: true } } } });
  return NextResponse.json({ subjects });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!name || !code) return NextResponse.json({ error: "Subject name and code are required." }, { status: 400 });
    const classIds: string[] = Array.isArray(body.classIds) ? body.classIds.filter((id: unknown): id is string => typeof id === "string") : [];
    const subject = await prisma.subject.create({
      data: { name, code, classes: { create: [...new Set(classIds)].map((classId) => ({ schoolClass: { connect: { id: classId } } })) } },
      include: { classes: { include: { schoolClass: true } } },
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "CREATE_SUBJECT", entity: "Subject", entityId: subject.id } });
    return NextResponse.json({ success: true, subject }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create subject." }, { status: 400 });
  }
}
