import {requireRole} from "@/lib/auth";
import {DashboardShell} from "@/components/dashboard-shell";
export default async function DashboardLayout({children}:{children:React.ReactNode}){const user=await requireRole(["ADMIN","TEACHER","MANAGEMENT"]);return <DashboardShell user={user}>{children}</DashboardShell>}
