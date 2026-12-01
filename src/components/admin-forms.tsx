"use client";
import { FormEvent, useEffect, useState } from "react";

type Choice = { id: string; name: string; level?: number; terms?: Array<{ id: string; number: string }>; subjects?: Array<{ id: string; subject: { name: string } }> };
type TeacherChoice = { id: string; staffNumber: string; user: { name: string } };
type StudentChoice = { id: string; admissionNo: string; firstName: string; lastName: string; enrollments: Array<{ sessionId: string }> };
const inputClass = "dashboard-input mt-1";
const labelClass = "block text-xs text-zinc-400";
const buttonClass = "rounded-xl bg-[#d9d6ff] px-4 py-2.5 text-xs font-semibold text-[#171525] disabled:opacity-50";
function Field({ label, name, type = "text", required = false }: { label: string; name: string; type?: string; required?: boolean }) {
  return <label className={labelClass}>{label}<input className={inputClass} name={name} type={type} required={required} /></label>;
}
function SelectField({ label, name, options, required = false }: { label: string; name: string; options: Array<{ id: string; label: string }>; required?: boolean }) {
  return <label className={labelClass}>{label}<select className={inputClass} name={name} required={required} defaultValue=""><option value="">Select {label.toLowerCase()}</option>{options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>;
}
export function AdminForms({ section }: { section: string }) {
  const [classes, setClasses] = useState<Choice[]>([]);
  const [subjects, setSubjects] = useState<Choice[]>([]);
  const [sessions, setSessions] = useState<Choice[]>([]);
  const [teachers, setTeachers] = useState<TeacherChoice[]>([]);
  const [students, setStudents] = useState<StudentChoice[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/classes").then((r) => r.ok ? r.json() : { classes: [] }),
      fetch("/api/subjects").then((r) => r.ok ? r.json() : { subjects: [] }),
      fetch("/api/sessions").then((r) => r.ok ? r.json() : { sessions: [] }),
      fetch("/api/teachers").then((r) => r.ok ? r.json() : { teachers: [] }),
      fetch("/api/students").then((r) => r.ok ? r.json() : { students: [] }),
    ]).then(([classData, subjectData, sessionData, teacherData, studentData]) => {
      if (!active) return;
      setClasses(classData.classes ?? []);
      setSubjects(subjectData.subjects ?? []);
      setSessions(sessionData.sessions ?? []);
      setTeachers(teacherData.teachers ?? []);
      setStudents(studentData.students ?? []);
    }).catch(() => setMessage("Unable to load the academic options."));
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>, path: string, multiFields: string[] = []) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const body: Record<string, unknown> = Object.fromEntries(formData.entries());
    for (const name of multiFields) body[name] = formData.getAll(name).map(String);
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save this record.");
      setMessage(data.temporaryPin ? "Created. Issue this one-time student portal PIN securely: " + data.temporaryPin : "Saved successfully.");
      form.reset();
      const [classData, subjectData, sessionData, teacherData, studentData] = await Promise.all([
        fetch("/api/classes").then((r) => r.json()), fetch("/api/subjects").then((r) => r.json()),
        fetch("/api/sessions").then((r) => r.json()), fetch("/api/teachers").then((r) => r.json()), fetch("/api/students").then((r) => r.json()),
      ]);
      setClasses(classData.classes ?? []); setSubjects(subjectData.subjects ?? []);
      setSessions(sessionData.sessions ?? []); setTeachers(teacherData.teachers ?? []); setStudents(studentData.students ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save this record.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch("/api/school-profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save school profile.");
      setMessage("School branding and report details saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save school profile."); }
    finally { setBusy(false); }
  }

  if (section === "students") return <div className="mb-6 grid gap-5 xl:grid-cols-2"><section className="dashboard-card p-5"><h2 className="text-sm font-semibold">Register student</h2><p className="mt-1 text-xs text-zinc-500">A portal PIN is generated automatically. Copy it at creation because it is not shown again.</p><form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => submit(e, "/api/students")}><Field label="Admission number" name="admissionNo" required/><Field label="First name" name="firstName" required/><Field label="Surname" name="lastName" required/><Field label="Middle name" name="middleName"/><label className={labelClass}>Gender<select className={inputClass} name="gender" defaultValue=""><option value="">Not specified</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></select></label><Field label="Date of birth" name="dateOfBirth" type="date"/><SelectField label="Enrol in class" name="classId" options={classes.map((x) => ({ id: x.id, label: x.name }))}/><SelectField label="Academic session" name="sessionId" options={sessions.map((x) => ({ id: x.id, label: x.name }))}/><div className="flex items-end"><button className={buttonClass} disabled={busy}>Register student</button></div></form>{message&&<p className="mt-4 break-words text-xs text-amber-200">{message}</p>}</section><section className="dashboard-card p-5"><h2 className="text-sm font-semibold">Enrol existing student</h2><p className="mt-1 text-xs text-zinc-500">Use this when moving a continuing student into a new academic session.</p><form className="mt-4 grid gap-3" onSubmit={(e) => submit(e, "/api/enrollments")}><SelectField label="Student" name="studentId" required options={students.map((x) => ({ id: x.id, label: x.admissionNo + " · " + x.lastName + ", " + x.firstName }))}/><SelectField label="New class" name="classId" required options={classes.map((x) => ({ id: x.id, label: x.name }))}/><SelectField label="Academic session" name="sessionId" required options={sessions.map((x) => ({ id: x.id, label: x.name }))}/><button className={buttonClass} disabled={busy}>Create enrolment</button></form></section></div>;

  if (section === "teachers") return <section className="dashboard-card mb-6 p-5"><h2 className="text-sm font-semibold">Create teacher account</h2><p className="mt-1 text-xs text-zinc-500">Give the teacher an initial password through a secure channel.</p><form className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(e) => submit(e, "/api/teachers")}><Field label="Full name" name="name" required/><Field label="Email address" name="email" type="email" required/><Field label="Staff number" name="staffNumber" required/><Field label="Initial password (10+ characters)" name="initialPassword" type="password" required/><div className="flex items-end"><button className={buttonClass} disabled={busy}>Create teacher</button></div></form>{message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}</section>;

  if (section === "classes") return <section className="dashboard-card mb-6 p-5"><h2 className="text-sm font-semibold">Create class</h2><form className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(e) => submit(e, "/api/classes", ["subjectIds"])}><Field label="Class name" name="name" required/><Field label="Class level (number)" name="level" type="number" required/><label className={labelClass}>Subjects offered<select multiple className={inputClass + " min-h-28"} name="subjectIds">{subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><div className="flex items-end"><button className={buttonClass} disabled={busy}>Create class</button></div></form>{message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}</section>;

  if (section === "subjects") return <section className="dashboard-card mb-6 p-5"><h2 className="text-sm font-semibold">Create subject</h2><form className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(e) => submit(e, "/api/subjects", ["classIds"])}><Field label="Subject name" name="name" required/><Field label="Subject code" name="code" required/><label className={labelClass}>Offer in classes<select multiple className={inputClass + " min-h-28"} name="classIds">{classes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><div className="flex items-end"><button className={buttonClass} disabled={busy}>Create subject</button></div></form>{message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}</section>;

  if (section === "sessions") return <div className="mb-6 grid gap-5 xl:grid-cols-2"><section className="dashboard-card p-5"><h2 className="text-sm font-semibold">Create academic session</h2><p className="mt-1 text-xs text-zinc-500">Each session is created with all three terms and a configured resumption date.</p><form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => submit(e, "/api/sessions")}><Field label="Session name (e.g. 2026/2027)" name="name" required/><Field label="Start date" name="startDate" type="date" required/><Field label="End date" name="endDate" type="date" required/><Field label="First-term resumption" name="firstResumptionDate" type="date" required/><Field label="Second-term resumption" name="secondResumptionDate" type="date" required/><Field label="Third-term resumption" name="thirdResumptionDate" type="date" required/><div className="flex items-end"><button className={buttonClass} disabled={busy}>Create session</button></div></form>{message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}</section><section className="dashboard-card p-5"><h2 className="text-sm font-semibold">Assign teacher to subject</h2><p className="mt-1 text-xs text-zinc-500">Assignments create the required three-component result sheet automatically.</p><form className="mt-4 grid gap-3" onSubmit={(e) => submit(e, "/api/assignments")}><SelectField label="Teacher" name="teacherId" required options={teachers.map((x) => ({ id: x.id, label: x.user.name + " · " + x.staffNumber }))}/><SelectField label="Class / subject" name="classSubjectId" required options={classes.flatMap((c) => (c.subjects ?? []).map((s) => ({ id: s.id, label: c.name + " · " + s.subject.name })))}/><SelectField label="Term" name="termId" required options={sessions.flatMap((s) => (s.terms ?? []).map((t) => ({ id: t.id, label: s.name + " · " + t.number.toLowerCase() })))}/><button className={buttonClass} disabled={busy}>Create assignment</button></form>{message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}</section></div>;

  if (section === "settings") return <section className="dashboard-card mb-6 p-5"><h2 className="text-sm font-semibold">School identity and report branding</h2><p className="mt-1 text-xs text-zinc-500">These details appear on the formal parent-facing report card.</p><ProfileFields onSubmit={saveProfile} busy={busy}/>{message&&<p className="mt-4 text-xs text-amber-200">{message}</p>}</section>;
  return null;
}

function ProfileFields({ onSubmit, busy }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; busy: boolean }) {
  const [profile, setProfile] = useState<Record<string, string>>({});
  useEffect(() => { fetch("/api/school-profile").then((r) => r.json()).then((data) => setProfile(data.profile ?? {})).catch(() => undefined); }, []);
  return <form className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onSubmit={onSubmit}>
    {(["schoolName","reportTitle","logoUrl","address","phone","email","headteacherName"] as const).map((key) => <label key={key} className={labelClass}>{({schoolName:"School name",reportTitle:"Report heading",logoUrl:"Logo image URL",address:"School address",phone:"Phone number",email:"School email",headteacherName:"Headteacher / principal"} as Record<string,string>)[key]}<input className={inputClass} name={key} value={profile[key] ?? ""} onChange={(event) => setProfile((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
    <div className="flex items-end"><button className={buttonClass} disabled={busy}>Save school profile</button></div>
  </form>;
}
