import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { generateClassReports } from "@/services/result-workflow";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Administrator access required." }, { status: user ? 403 : 401 });
  try {
    const body = await request.json();
    if (typeof body.classId !== "string" || typeof body.termId !== "string") return NextResponse.json({ error: "Class and term are required." }, { status: 400 });
    const reports = await generateClassReports({ classId: body.classId, termId: body.termId, actorId: user.id });
    return NextResponse.json({ success: true, generated: reports.length, reports });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to generate reports." }, { status: 400 });
  }
}
