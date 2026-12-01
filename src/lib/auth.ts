"use server";
import { cookies } from "next/headers";
import jwt from "jsonwebtoken";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type SessionUser = { id: string; name: string; email: string; role: UserRole };

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get("school_session")?.value;
  if (!token || !process.env.JWT_SECRET) return null;
  let payload: { id?: string };
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET) as { id?: string };
  } catch {
    return null;
  }
  if (!payload.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function requireRole(roles: UserRole[]) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(user.role === "TEACHER" ? "/teacher" : user.role === "MANAGEMENT" ? "/management" : "/admin");
  return user;
}
