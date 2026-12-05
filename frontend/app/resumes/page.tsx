import Link from "next/link";
import { Upload } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { ResumeLibrary } from "@/components/resume/resume-library";
import { buttonVariants } from "@/components/ui/button";
import { requirePageAuth } from "@/lib/auth/session";
import { listUserResumes } from "@/services/database";
import type { ResumeRecord } from "@/types";

export const dynamic = "force-dynamic";

export default async function ResumesListPage() {
  const authUser = await requirePageAuth("/resumes");

  let resumes: ResumeRecord[] = [];
  try {
    const result = await listUserResumes(authUser.id, {
      page: 1,
      limit: 20,
      skip: 0,
    });
    resumes = result.items.map((doc) => ({
      id: doc._id,
      title: doc.title,
      fileName: doc.fileName,
      fileType: doc.fileType,
      fileSizeBytes: doc.fileSizeBytes,
      parsedData: doc.parsedData,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    }));
  } catch {
    resumes = [];
  }

  return (
    <AppShell
      title="My Resumes"
      description="Manage uploaded resume documents and launch new analyses"
      actions={
        <Link href="/resumes/upload" className={buttonVariants({ size: "sm" })}>
          <Upload className="h-3.5 w-3.5" />
          Upload Resume
        </Link>
      }
    >
      <ResumeLibrary initialResumes={resumes} />
    </AppShell>
  );
}
