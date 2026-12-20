import { AppShell } from "@/components/layout/app-shell";
import { ResumeUploadForm } from "@/components/resume/resume-upload-form";
import { requirePageAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ResumeUploadPage() {
  const authUser = await requirePageAuth("/resumes/upload");

  return (
    <AppShell
      title="Upload Resume"
      description="Upload PDF or DOCX documents for structured parsing and ATS heuristic scoring"
      user={{
        name: authUser.name,
        email: authUser.email,
        provider: authUser.provider,
      }}
    >
      <ResumeUploadForm />
    </AppShell>
  );
}
