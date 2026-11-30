import { NextResponse } from "next/server";
import { Prisma, ScoreSheetStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateAssessmentScore } from "@/lib/grading";

async function authorizedSheet(id: string, user: { id: string; role: string }) {
  const sheet = await prisma.resultSheet.findUnique({
    where: { id },
    include: { assignment: { include: { teacher: true, classSubject: { include: { schoolClass: true, subject: true } }, term: { include: { session: true } } } }, assessments: true },
  });
  if (!sheet) return { sheet: null, error: "Result sheet not found." };
  if (user.role === "TEACHER" && sheet.assignment.teacher.userId !== user.id) return { sheet: null, error: "You are not assigned to this result sheet." };
  if (user.role !== "ADMIN" && user.role !== "TEACHER") return { sheet: null, error: "Forbidden." };
  return { sheet, error: null };
}

async function returnedEnrollmentIds(sheet: NonNullable<Awaited<ReturnType<typeof authorizedSheet>>["sheet"]>) {
  const reports = await prisma.studentReport.findMany({
    where: {
      termId: sheet.assignment.termId,
      status: "RETURNED",
      enrollment: {
        classId: sheet.assignment.classSubject.classId,
        sessionId: sheet.assignment.term.sessionId,
      },
    },
    select: { enrollmentId: true },
  });
  return new Set(reports.map((report) => report.enrollmentId));
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  const result = await authorizedSheet(id, user);
  if (!result.sheet) return NextResponse.json({ error: result.error }, { status: result.error === "Forbidden." ? 403 : 404 });
  const sheet = result.sheet;
  const allEnrollments = await prisma.enrollment.findMany({
    where: { classId: sheet.assignment.classSubject.classId, sessionId: sheet.assignment.term.sessionId, student: { isActive: true } },
    include: { student: true },
    orderBy: { student: { lastName: "asc" } },
  });
  const correctionMode = sheet.status === ScoreSheetStatus.SUBMITTED;
  const returnedIds = correctionMode ? await returnedEnrollmentIds(sheet) : new Set<string>();
  if (correctionMode && returnedIds.size === 0) {
    return NextResponse.json({ error: "This submitted sheet has no returned student reports awaiting correction." }, { status: 409 });
  }
  const enrollments = correctionMode ? allEnrollments.filter((row) => returnedIds.has(row.id)) : allEnrollments;
  const scores = enrollments.length
    ? await prisma.score.findMany({ where: { resultSheetId: id, enrollmentId: { in: enrollments.map((row) => row.id) } } })
    : [];
  return NextResponse.json({ sheet, enrollments, scores, correctionMode });
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  const result = await authorizedSheet(id, user);
  if (!result.sheet) return NextResponse.json({ error: result.error }, { status: result.error === "Forbidden." ? 403 : 404 });
  const sheet = result.sheet;
  const correctionMode = sheet.status === ScoreSheetStatus.SUBMITTED;
  if (!correctionMode && sheet.status !== ScoreSheetStatus.DRAFT && sheet.status !== ScoreSheetStatus.RETURNED) {
    return NextResponse.json({ error: "This score sheet is locked." }, { status: 409 });
  }
  try {
    const body = await request.json();
    if (!Array.isArray(body.scores) || body.scores.length === 0) return NextResponse.json({ error: "Provide at least one score to save." }, { status: 400 });
    const enrollments = await prisma.enrollment.findMany({
      where: { classId: sheet.assignment.classSubject.classId, sessionId: sheet.assignment.term.sessionId, student: { isActive: true } },
      select: { id: true },
    });
    const returnedIds = correctionMode ? await returnedEnrollmentIds(sheet) : new Set(enrollments.map((row) => row.id));
    if (correctionMode && returnedIds.size === 0) return NextResponse.json({ error: "There are no returned reports to correct." }, { status: 409 });
    const writableEnrollmentIds = returnedIds;
    const assessments = new Map(sheet.assessments.map((item) => [item.id, item]));
    const submitted = new Set<string>();
    const values: Array<{ assessmentId: string; enrollmentId: string; score: Prisma.Decimal }> = [];
    for (const row of body.scores) {
      if (typeof row.assessmentId !== "string" || typeof row.enrollmentId !== "string" || !writableEnrollmentIds.has(row.enrollmentId)) {
        throw new Error("You can only change scores for student reports that management has returned.");
      }
      const assessment = assessments.get(row.assessmentId);
      if (!assessment) throw new Error("A score row references an assessment outside this sheet.");
      const key = row.assessmentId + ":" + row.enrollmentId;
      if (submitted.has(key)) throw new Error("A student has duplicate entries for the same assessment.");
      submitted.add(key);
      validateAssessmentScore(assessment.type, Number(row.score));
      values.push({ assessmentId: row.assessmentId, enrollmentId: row.enrollmentId, score: new Prisma.Decimal(Number(row.score).toFixed(2)) });
    }
    await prisma.$transaction(async (tx) => {
      for (const item of values) {
        await tx.score.upsert({
          where: { assessmentId_enrollmentId: { assessmentId: item.assessmentId, enrollmentId: item.enrollmentId } },
          update: { score: item.score, resultSheetId: id },
          create: { resultSheetId: id, assessmentId: item.assessmentId, enrollmentId: item.enrollmentId, score: item.score },
        });
      }
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: correctionMode ? "SAVE_RETURNED_REPORT_CORRECTIONS" : "SAVE_SCORE_ENTRIES",
          entity: "ResultSheet",
          entityId: id,
          details: { submittedRows: values.length, correctionMode },
        },
      });
    });
    return NextResponse.json({
      success: true,
      saved: values.length,
      message: correctionMode ? "Corrections saved. An administrator must regenerate the class report pack before these reports return to management review." : "Scores saved.",
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save scores." }, { status: 400 });
  }
}
