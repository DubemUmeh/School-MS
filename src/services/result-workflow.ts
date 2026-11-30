import { randomUUID } from "node:crypto";
import { ApprovalAction, AssessmentType, Prisma, ReportStatus, ScoreSheetStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ASSESSMENT_COMPONENTS, calculateGrade } from "@/lib/grading";

export async function submitResultSheet(sheetId: string, teacherUserId: string) {
  return prisma.$transaction(async (tx) => {
    const sheet = await tx.resultSheet.findUnique({
      where: { id: sheetId },
      include: { assignment: { include: { teacher: true, classSubject: { include: { schoolClass: true } }, term: true } }, assessments: true },
    });
    if (!sheet) throw new Error("Result sheet not found.");
    const actor = await tx.user.findUnique({ where: { id: teacherUserId }, select: { role: true } });
    if (!actor || (actor.role !== "ADMIN" && sheet.assignment.teacher.userId !== teacherUserId)) throw new Error("You are not assigned to this result sheet.");
    if (sheet.status !== ScoreSheetStatus.DRAFT && sheet.status !== ScoreSheetStatus.RETURNED) throw new Error("This result sheet cannot be submitted in its current state.");
    if (sheet.assessments.length !== 3) throw new Error("A result sheet must contain exactly three assessment components.");
    for (const component of ASSESSMENT_COMPONENTS) {
      const assessment = sheet.assessments.find((item) => item.type === component.type);
      if (!assessment || Number(assessment.maxScore) !== component.maxScore) throw new Error("Assessment configuration must be 1st Test (20), 2nd Test (20) and Exam (60).");
    }
    const enrollments = await tx.enrollment.findMany({
      where: { classId: sheet.assignment.classSubject.schoolClass.id, sessionId: sheet.assignment.term.sessionId, student: { isActive: true } },
      select: { id: true },
    });
    if (!enrollments.length) throw new Error("No students are enrolled in this class for the selected session.");
    const scores = await tx.score.findMany({
      where: { resultSheetId: sheet.id },
      select: { assessmentId: true, enrollmentId: true, score: true, assessment: { select: { maxScore: true } } },
    });
    const validEnrollmentIds = new Set(enrollments.map((item) => item.id));
    const expectedCount = enrollments.length * 3;
    const keys = new Set(scores.map((item) => item.assessmentId + ":" + item.enrollmentId));
    if (scores.length !== expectedCount || scores.some((item) => !validEnrollmentIds.has(item.enrollmentId))) {
      throw new Error("Every enrolled student must have a score for all three assessment components.");
    }
    for (const enrollment of enrollments) for (const assessment of sheet.assessments) {
      if (!keys.has(assessment.id + ":" + enrollment.id)) throw new Error("One or more student assessment scores are missing.");
    }
    if (scores.some((item) => item.score.lt(0) || item.score.gt(item.assessment.maxScore))) throw new Error("One or more scores are outside the allowed range.");
    const updated = await tx.resultSheet.update({ where: { id: sheet.id }, data: { status: ScoreSheetStatus.SUBMITTED, submittedAt: new Date() } });
    await tx.auditLog.create({ data: { userId: teacherUserId, action: "SUBMIT_RESULT_SHEET", entity: "ResultSheet", entityId: sheet.id, details: { scoreCount: scores.length } } });
    return updated;
  });
}

export async function generateClassReports(input: { classId: string; termId: string; actorId: string }) {
  return prisma.$transaction(async (tx) => {
    const term = await tx.term.findUnique({ where: { id: input.termId }, include: { session: true } });
    const schoolClass = await tx.schoolClass.findUnique({ where: { id: input.classId }, include: { subjects: { include: { subject: true } } } });
    if (!term || !schoolClass) throw new Error("Selected class or term does not exist.");
    if (!schoolClass.subjects.length) throw new Error("Add subjects to this class before generating reports.");

    const sheets = await tx.resultSheet.findMany({
      where: { status: ScoreSheetStatus.SUBMITTED, assignment: { termId: term.id, classSubject: { classId: schoolClass.id } } },
      include: { assignment: { include: { classSubject: { include: { subject: true } } } }, assessments: true, scores: { include: { assessment: true } } },
    });
    if (sheets.length !== schoolClass.subjects.length) throw new Error("Every subject offered by this class must have a submitted result sheet.");

    const sheetsBySubject = new Map(sheets.map((sheet) => [sheet.assignment.classSubject.subjectId, sheet]));
    const scoresBySubject = new Map<string, Map<string, Map<AssessmentType, number>>>();
    for (const classSubject of schoolClass.subjects) {
      const sheet = sheetsBySubject.get(classSubject.subjectId);
      if (!sheet) throw new Error("A submitted result sheet is missing for " + classSubject.subject.name + ".");
      if (sheet.assessments.length !== 3 || ASSESSMENT_COMPONENTS.some((component) => !sheet.assessments.some((assessment) => assessment.type === component.type && Number(assessment.maxScore) === component.maxScore))) {
        throw new Error("Assessment configuration is invalid for " + classSubject.subject.name + ".");
      }
      const studentScores = new Map<string, Map<AssessmentType, number>>();
      for (const score of sheet.scores) {
        let components = studentScores.get(score.enrollmentId);
        if (!components) {
          components = new Map<AssessmentType, number>();
          studentScores.set(score.enrollmentId, components);
        }
        components.set(score.assessment.type, Number(score.score));
      }
      scoresBySubject.set(classSubject.subjectId, studentScores);
    }

    const enrollments = await tx.enrollment.findMany({
      where: { classId: schoolClass.id, sessionId: term.sessionId, student: { isActive: true } },
      include: { student: true },
    });
    if (!enrollments.length) throw new Error("There are no active students enrolled in this class.");

    const previousReports = await tx.studentReport.findMany({
      where: { termId: term.id, enrollmentId: { in: enrollments.map((item) => item.id) } },
      orderBy: { version: "desc" },
      select: { id: true, enrollmentId: true, version: true, status: true },
    });
    const previousByEnrollment = new Map<string, (typeof previousReports)[number]>();
    for (const previous of previousReports) {
      if (!previousByEnrollment.has(previous.enrollmentId)) previousByEnrollment.set(previous.enrollmentId, previous);
    }
    const latestReports = [...previousByEnrollment.values()];
    if (latestReports.some((report) => report.status === ReportStatus.PUBLISHED)) {
      throw new Error("A published result already exists for this class and term. Published reports cannot be regenerated.");
    }
    if (latestReports.length && !latestReports.some((report) => report.status === ReportStatus.RETURNED)) {
      throw new Error("A class report pack can only be regenerated after management has returned at least one student report for correction.");
    }

    const calculated: Array<{
      enrollmentId: string;
      totalScore: number;
      average: number;
      subjectRows: Array<{
        subjectId: string;
        firstTest: number;
        secondTest: number;
        examination: number;
        total: number;
        grade: ReturnType<typeof calculateGrade>;
      }>;
    }> = [];

    for (const enrollment of enrollments) {
      const subjectRows = schoolClass.subjects.map((classSubject) => {
        const components = scoresBySubject.get(classSubject.subjectId)?.get(enrollment.id);
        const firstTest = components?.get(AssessmentType.FIRST_TEST);
        const secondTest = components?.get(AssessmentType.SECOND_TEST);
        const examination = components?.get(AssessmentType.EXAMINATION);
        if (firstTest === undefined || secondTest === undefined || examination === undefined) {
          throw new Error("Missing assessment score for " + enrollment.student.admissionNo + " in " + classSubject.subject.name + ".");
        }
        if (firstTest > 20 || secondTest > 20 || examination > 60) throw new Error("A score exceeds its configured maximum.");
        const total = firstTest + secondTest + examination;
        return { subjectId: classSubject.subjectId, firstTest, secondTest, examination, total, grade: calculateGrade(total) };
      });
      const totalScore = subjectRows.reduce((sum, row) => sum + row.total, 0);
      calculated.push({ enrollmentId: enrollment.id, totalScore, average: totalScore / subjectRows.length, subjectRows });
    }

    calculated.sort((a, b) => b.average - a.average);
    const reportRecords: Array<{ id: string; enrollmentId: string; version: number; totalScore: number; average: number; position: number }> = [];
    let currentPosition = 0;
    let lastAverage: number | null = null;
    for (let index = 0; index < calculated.length; index++) {
      const item = calculated[index];
      if (lastAverage === null || Math.abs(item.average - lastAverage) > 0.0001) currentPosition = index + 1;
      lastAverage = item.average;
      const previous = previousByEnrollment.get(item.enrollmentId);
      reportRecords.push({
        id: randomUUID(),
        enrollmentId: item.enrollmentId,
        version: (previous?.version ?? 0) + 1,
        totalScore: item.totalScore,
        average: item.average,
        position: currentPosition,
      });
    }

    const previousReportIds = latestReports.map((report) => report.id);
    if (previousReportIds.length) {
      await tx.studentReport.updateMany({
        where: { id: { in: previousReportIds } },
        data: { status: ReportStatus.SUPERSEDED },
      });
    }

    const reportRows = reportRecords.map((report) => ({
      id: report.id,
      enrollmentId: report.enrollmentId,
      termId: term.id,
      version: report.version,
      status: ReportStatus.READY_FOR_REVIEW,
      totalScore: new Prisma.Decimal(report.totalScore.toFixed(2)),
      average: new Prisma.Decimal(report.average.toFixed(2)),
      position: report.position,
    }));
    for (let index = 0; index < reportRows.length; index += 1000) {
      await tx.studentReport.createMany({ data: reportRows.slice(index, index + 1000) });
    }

    const subjectResultRows = reportRecords.flatMap((report, index) =>
      calculated[index].subjectRows.map((row) => ({
        id: randomUUID(),
        reportId: report.id,
        subjectId: row.subjectId,
        firstTest: new Prisma.Decimal(row.firstTest.toFixed(2)),
        secondTest: new Prisma.Decimal(row.secondTest.toFixed(2)),
        examination: new Prisma.Decimal(row.examination.toFixed(2)),
        totalScore: new Prisma.Decimal(row.total.toFixed(2)),
        maxScore: new Prisma.Decimal(100),
        percentage: new Prisma.Decimal(row.total.toFixed(2)),
        grade: row.grade.grade,
        remark: row.grade.remark,
      })),
    );
    for (let index = 0; index < subjectResultRows.length; index += 1000) {
      await tx.subjectResult.createMany({ data: subjectResultRows.slice(index, index + 1000) });
    }

    await tx.auditLog.create({
      data: {
        userId: input.actorId,
        action: "GENERATE_CLASS_REPORTS",
        entity: "SchoolClass",
        entityId: schoolClass.id,
        details: { termId: term.id, reportCount: reportRecords.length, subjectResultCount: subjectResultRows.length },
      },
    });
    return reportRecords.map((report) => ({
      id: report.id,
      enrollmentId: report.enrollmentId,
      average: report.average,
      position: report.position,
    }));
  }, { maxWait: 10000, timeout: 120000 });
}

export async function reviewStudentReport(input: { reportId: string; reviewerId: string; action: "APPROVED" | "RETURNED" | "REJECTED"; comment?: string }) {
  return prisma.$transaction(async (tx) => {
    const report = await tx.studentReport.findUnique({ where: { id: input.reportId }, include: { enrollment: true, subjects: true } });
    if (!report) throw new Error("Student report not found.");
    if (report.status !== ReportStatus.READY_FOR_REVIEW && report.status !== ReportStatus.RETURNED) throw new Error("Only reports awaiting review or returned reports can be processed.");
    if (input.action !== "APPROVED" && !input.comment?.trim()) throw new Error("A reason is required when returning a report.");
    const nextStatus = input.action === "APPROVED" ? ReportStatus.APPROVED : ReportStatus.RETURNED;
    const approvalAction = input.action === "APPROVED" ? ApprovalAction.APPROVED : input.action === "REJECTED" ? ApprovalAction.REJECTED : ApprovalAction.RETURNED;
    const updated = await tx.studentReport.update({
      where: { id: report.id },
      data: { status: nextStatus, ...(nextStatus === ReportStatus.APPROVED ? { approvedAt: new Date() } : { approvedAt: null }), publishedAt: null },
    });
    await tx.resultApproval.create({ data: { reportId: report.id, reviewerId: input.reviewerId, action: approvalAction, comment: input.comment?.trim() || null } });
    await tx.auditLog.create({ data: { userId: input.reviewerId, action: input.action === "APPROVED" ? "APPROVE_STUDENT_REPORT" : "RETURN_STUDENT_REPORT", entity: "StudentReport", entityId: report.id, details: { comment: input.comment ?? null, version: report.version } } });
    return updated;
  });
}

export async function publishStudentReport(reportId: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const report = await tx.studentReport.findUnique({ where: { id: reportId } });
    if (!report) throw new Error("Student report not found.");
    if (report.status !== ReportStatus.APPROVED) throw new Error("Only approved reports can be published.");
    const updated = await tx.studentReport.update({ where: { id: reportId }, data: { status: ReportStatus.PUBLISHED, publishedAt: new Date() } });
    await tx.auditLog.create({ data: { userId: actorId, action: "PUBLISH_STUDENT_REPORT", entity: "StudentReport", entityId: reportId } });
    return updated;
  });
}
