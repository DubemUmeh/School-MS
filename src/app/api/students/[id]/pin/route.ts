import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import bcrypt from "bcrypt";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const pin = String(randomInt(100000, 1000000));
    const pinHash = await bcrypt.hash(pin, 12);
    await prisma.studentAccess.upsert({
      where: { studentId: id },
      update: { pinHash, isActive: true },
      create: { studentId: id, pinHash },
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "RESET_STUDENT_PIN", entity: "Student", entityId: id } });
    return NextResponse.json({ success: true, temporaryPin: pin });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to reset PIN." }, { status: 400 });
  }
}
