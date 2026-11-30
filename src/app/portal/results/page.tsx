import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import jwt from "jsonwebtoken";
import {prisma} from "@/lib/prisma";
import {StatusPill,Panel,EmptyState} from "@/components/ui";
export default async function PortalResults(){
 const token=(await cookies()).get("student_portal")?.value;
 if(!token||!process.env.JWT_SECRET)redirect("/portal");
 let payload:{studentId:string;portal:boolean};
 try{payload=jwt.verify(token,process.env.JWT_SECRET) as {studentId:string;portal:boolean}}catch{redirect("/portal")}
 if(!payload.portal||!payload.studentId)redirect("/portal");
 const student=await prisma.student.findUnique({where:{id:payload.studentId},include:{enrollments:{include:{schoolClass:true,reports:{where:{status:"PUBLISHED"},orderBy:{updatedAt:"desc"},include:{term:{include:{session:true}},subjects:{include:{subject:true}}}}}}}});
 if(!student)redirect("/portal");
 return <main className="min-h-screen bg-[#0b0b0c] px-4 py-10 text-white"><div className="mx-auto max-w-4xl"><div className="mb-8 flex items-center justify-between"><div><p className="text-xs uppercase tracking-[.2em] text-zinc-500">Student result portal</p><h1 className="mt-2 text-2xl font-semibold">{student.firstName} {student.lastName}</h1><p className="mt-1 text-sm text-zinc-500">{student.admissionNo}</p></div><form action={async()=>{"use server";(await cookies()).delete("student_portal");redirect("/portal")}}><button className="rounded-xl border border-white/10 px-4 py-2 text-xs text-zinc-300">Sign out</button></form></div>
 {student.enrollments.flatMap(e=>e.reports).length?student.enrollments.flatMap(e=>e.reports).map(report=><div key={report.id} className="mb-5"><Panel title={`${report.term.session.name} · ${report.term.number.toLowerCase()} term`} description={`${student.enrollments.find(e=>e.reports.some(r=>r.id===report.id))?.schoolClass.name??""} · Class position ${report.position??"—"} · Average ${Number(report.average).toFixed(1)}%`}><div className="mb-4"><StatusPill status={report.status}/></div><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-3">Subject</th><th className="pb-3">Score</th><th className="pb-3">Maximum</th><th className="pb-3">Grade</th><th className="pb-3">Remark</th></tr></thead><tbody>{report.subjects.map(s=><tr key={s.id} className="border-t border-white/[.07]"><td className="py-3">{s.subject.name}</td><td className="py-3">{Number(s.totalScore).toFixed(1)}</td><td className="py-3 text-zinc-400">{Number(s.maxScore).toFixed(1)}</td><td className="py-3 font-semibold">{s.grade}</td><td className="py-3 text-zinc-400">{s.remark??"—"}</td></tr>)}</tbody></table></div></Panel></div>):<EmptyState title="No published results" description="There are currently no published report cards for this student."/>}
 </div></main>
}
