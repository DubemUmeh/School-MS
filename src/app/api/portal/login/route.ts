import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, requestAddress } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const rate = checkRateLimit("parent-login:" + requestAddress(request), 8, 15 * 60 * 1000);
  if (!rate.allowed) return NextResponse.json(
    { error: "Too many PIN attempts. Try again later." },
    { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
  );
  try {
    const { admissionNo, pin } = await request.json();
    if (typeof admissionNo !== "string" || typeof pin !== "string" || !admissionNo.trim() || !/^\d{6}$/.test(pin)) {
      return NextResponse.json({ error: "Enter a valid admission number and six-digit PIN." }, { status: 400 });
    }
    const access = await prisma.studentAccess.findFirst({
      where: { isActive: true, student: { admissionNo: admissionNo.trim(), isActive: true } },
      include: { student: true },
    });
    if (!access || !(await bcrypt.compare(pin, access.pinHash))) {
      return NextResponse.json({ error: "Invalid admission number or PIN." }, { status: 401 });
    }
    if (!process.env.JWT_SECRET) return NextResponse.json({ error: "Portal authentication is not configured." }, { status: 500 });
    const token = jwt.sign({ studentId: access.studentId, portal: true }, process.env.JWT_SECRET, { expiresIn: "30m" });
    (await cookies()).set("student_portal", token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 1800,
    });
    await prisma.studentAccess.update({ where: { id: access.id }, data: { lastLoginAt: new Date() } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Unable to verify credentials." }, { status: 500 });
  }
}
