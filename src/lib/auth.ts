"use server";
import {cookies} from "next/headers";
import jwt from "jsonwebtoken";
import {redirect} from "next/navigation";
import {UserRole} from "@prisma/client";
export type SessionUser={id:string;name:string;email:string;role:UserRole};
export async function getCurrentUser():Promise<SessionUser|null>{
 const token=(await cookies()).get("school_session")?.value;
 if(!token||!process.env.JWT_SECRET)return null;
 try{return jwt.verify(token,process.env.JWT_SECRET) as SessionUser}catch{return null}
}
export async function requireRole(roles:UserRole[]){
 const user=await getCurrentUser();
 if(!user)redirect("/login");
 if(!roles.includes(user.role))redirect(user.role==="TEACHER"?"/teacher":user.role==="MANAGEMENT"?"/management":"/admin");
 return user;
}
