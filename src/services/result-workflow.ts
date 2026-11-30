import {ApprovalAction,ReportStatus,ScoreSheetStatus} from "@prisma/client";
import {prisma} from "@/lib/prisma";

export async function submitResultSheet(sheetId:string,teacherUserId:string){
 return prisma.$transaction(async tx=>{
  const sheet=await tx.resultSheet.findUnique({where:{id:sheetId},include:{assignment:{include:{teacher:true,classSubject:{include:{schoolClass:true}},term:true}},assessments:true}});
  if(!sheet)throw new Error("Result sheet not found.");
  if(sheet.assignment.teacher.userId!==teacherUserId)throw new Error("You are not assigned to this result sheet.");
  if(![ScoreSheetStatus.DRAFT,ScoreSheetStatus.RETURNED].includes(sheet.status))throw new Error("This result sheet cannot be submitted in its current state.");
  if(!sheet.assessments.length)throw new Error("Configure assessment components before submitting.");
  const enrollments=await tx.enrollment.findMany({where:{classId:sheet.assignment.classSubject.schoolClass.id,sessionId:sheet.assignment.term.sessionId},select:{id:true}});
  if(!enrollments.length)throw new Error("No students are enrolled in this class for the selected session.");
  const scores=await tx.score.findMany({where:{resultSheetId:sheet.id},select:{assessmentId:true,enrollmentId:true,score:true,assessment:{select:{maxScore:true}}}});
  const enrollmentIds=new Set(enrollments.map(e=>e.id));
  const expected=enrollments.length*sheet.assessments.length;
  const scoreKeys=new Set(scores.map(s=>`${s.assessmentId}:${s.enrollmentId}`));
  if(scores.length!==expected||scores.some(s=>!enrollmentIds.has(s.enrollmentId)))throw new Error("Every enrolled student must have a score for every assessment.");
  for(const enrollment of enrollments)for(const assessment of sheet.assessments)if(!scoreKeys.has(`${assessment.id}:${enrollment.id}`))throw new Error("One or more student assessment scores are missing.");
  if(scores.some(s=>s.score.lt(0)||s.score.gt(s.assessment.maxScore)))throw new Error("One or more scores are outside the allowed range.");
  const updated=await tx.resultSheet.update({where:{id:sheet.id},data:{status:ScoreSheetStatus.SUBMITTED,submittedAt:new Date()}});
  await tx.auditLog.create({data:{userId:teacherUserId,action:"SUBMIT_RESULT_SHEET",entity:"ResultSheet",entityId:sheet.id,details:{scoreCount:scores.length}}});
  return updated;
 });
}

export async function reviewStudentReport(input:{reportId:string;reviewerId:string;action:"APPROVED"|"RETURNED"|"REJECTED";comment?:string}){
 return prisma.$transaction(async tx=>{
  const report=await tx.studentReport.findUnique({where:{id:input.reportId},include:{enrollment:true,subjects:true}});
  if(!report)throw new Error("Student report not found.");
  if(report.status!==ReportStatus.READY_FOR_REVIEW)throw new Error("Only reports awaiting review can be approved or returned.");
  if(input.action!=="APPROVED"&&!input.comment?.trim())throw new Error("A reason is required when returning a report.");
  const nextStatus=input.action==="APPROVED"?ReportStatus.APPROVED:ReportStatus.RETURNED;
  const approvalAction=input.action==="APPROVED"?ApprovalAction.APPROVED:input.action==="REJECTED"?ApprovalAction.REJECTED:ApprovalAction.RETURNED;
  const updated=await tx.studentReport.update({where:{id:report.id},data:{status:nextStatus,...(nextStatus===ReportStatus.APPROVED?{approvedAt:new Date()}:{approvedAt:null})}});
  await tx.resultApproval.create({data:{reportId:report.id,reviewerId:input.reviewerId,action:approvalAction,comment:input.comment?.trim()||null}});
  await tx.auditLog.create({data:{userId:input.reviewerId,action:input.action==="APPROVED"?"APPROVE_STUDENT_REPORT":"RETURN_STUDENT_REPORT",entity:"StudentReport",entityId:report.id,details:{comment:input.comment??null,version:report.version}}});
  return updated;
 });
}
