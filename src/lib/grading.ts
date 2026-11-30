import { Grade } from "@prisma/client";

export const ASSESSMENT_COMPONENTS = [
  { type: "FIRST_TEST", name: "1st Test", maxScore: 20, position: 1 },
  { type: "SECOND_TEST", name: "2nd Test", maxScore: 20, position: 2 },
  { type: "EXAMINATION", name: "Exam", maxScore: 60, position: 3 },
] as const;

export const GRADING_SCALE = [
  { min: 80, grade: Grade.A, remark: "Excellent" },
  { min: 60, grade: Grade.B, remark: "Very Good" },
  { min: 50, grade: Grade.C, remark: "Good" },
  { min: 40, grade: Grade.D, remark: "Pass" },
  { min: 0, grade: Grade.F, remark: "Fail" },
] as const;

export function calculateGrade(score: number) {
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error("Score must be between 0 and 100.");
  }
  const result = GRADING_SCALE.find((item) => score >= item.min);
  if (!result) throw new Error("Unable to calculate grade.");
  return result;
}

export function validateAssessmentScore(type: string, value: number) {
  const component = ASSESSMENT_COMPONENTS.find((item) => item.type === type);
  if (!component) throw new Error("Unknown assessment component.");
  if (!Number.isFinite(value) || value < 0 || value > component.maxScore) {
    throw new Error(component.name + " score must be between 0 and " + component.maxScore + ".");
  }
  return component;
}
