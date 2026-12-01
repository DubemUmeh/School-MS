import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { publishStudentReport } from "@/services/result-workflow";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "MANAGEMENT")) return NextResponse.json({ error: "Administrator or management access required." }, { status: user ? 403 : 401 });
  try {
    const { id } = await params;
    const report = await publishStudentReport(id, user.id);
    return NextResponse.json({ success: true, report });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to publish report." }, { status: 400 });
  }
}
