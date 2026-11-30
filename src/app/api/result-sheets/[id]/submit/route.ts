import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";
import {submitResultSheet} from "@/services/result-workflow";
export async function POST(_:Request,{params}:{params:Promise<{id:string}>}){
 const user=await getCurrentUser();
 if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 if(user.role!=="TEACHER"&&user.role!=="ADMIN")return NextResponse.json({error:"Forbidden."},{status:403});
 try{const {id}=await params;const sheet=await submitResultSheet(id,user.id);return NextResponse.json({success:true,sheet})}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to submit result sheet."},{status:400})}
}
