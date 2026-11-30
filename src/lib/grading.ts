import {Grade} from "@prisma/client";
export const GRADING_SCALE=[
 {min:80,grade:Grade.A,remark:"Excellent"},
 {min:70,grade:Grade.B,remark:"Very good"},
 {min:60,grade:Grade.C,remark:"Good"},
 {min:50,grade:Grade.D,remark:"Credit"},
 {min:40,grade:Grade.E,remark:"Pass"},
 {min:0,grade:Grade.F,remark:"Fail"},
] as const;
export function calculateGrade(score:number){
 const grade=GRADING_SCALE.find(item=>score>=item.min);
 if(!grade||score>100||score<0)throw new Error("Score must be between 0 and 100.");
 return grade;
}
