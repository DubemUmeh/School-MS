import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";
import {reviewStudentReport} from "@/services/result-workflow";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await getCurrentUser();
 if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 if(user.role!=="ADMIN"&&user.role!=="MANAGEMENT")return NextResponse.json({error:"Forbidden."},{status:403});
 try{
  const {id}=await params;const body=await request.json();
  if(!["APPROVED","RETURNED","REJECTED"].includes(body.action))return NextResponse.json({error:"Invalid review action."},{status:400});
  const report=await reviewStudentReport({reportId:id,reviewerId:user.id,action:body.action,comment:typeof body.comment==="string"?body.comment:undefined});
  return NextResponse.json({success:true,report});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to review report."},{status:400})}
}
