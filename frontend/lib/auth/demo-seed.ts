import type { DemoAccountDefinition } from "@/lib/auth/demo-accounts";
import { hashPassword } from "@/lib/auth/password";
import { PREVIEW_RESUMES } from "@/lib/mock-data";
import { connectToDatabase } from "@/lib/mongodb";
import { ResumeModel, UserModel, type UserDocument } from "@/models";

function buildExtractedTextFromPreview(index: number): string {
  const template = PREVIEW_RESUMES[index] ?? PREVIEW_RESUMES[0];
  const { parsedData } = template;

  return [
    parsedData.fullName ?? "",
    [
      parsedData.location,
      parsedData.email,
      parsedData.phone,
      parsedData.linkedinUrl,
      parsedData.githubUrl,
    ]
      .filter(Boolean)
      .join(" | "),
    "",
    "Professional Summary",
    parsedData.summary ?? "",
    "",
    "Technical Skills",
    parsedData.technicalSkills.join(", "),
    "",
    "Soft Skills",
    parsedData.softSkills.join(", "),
    "",
    "Work Experience",
    ...parsedData.experience.flatMap((exp) => [
      `${exp.title} | ${exp.company} (${exp.startDate ?? ""} - ${exp.endDate ?? ""})`,
      ...exp.highlights.map((bullet) => `- ${bullet}`),
    ]),
    "",
    "Projects",
    ...parsedData.projects.map(
      (proj) =>
        `${proj.name}: ${proj.description} (${proj.technologies.join(", ")})`
    ),
    "",
    "Education",
    ...parsedData.education.map(
      (edu) =>
        `${edu.institution} - ${edu.degree}${edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ""} (${edu.startDate ?? ""} - ${edu.endDate ?? ""})`
    ),
    "",
    "Certifications",
    ...parsedData.certifications.map((cert) => `- ${cert}`),
  ]
    .filter((line) => line !== undefined)
    .join("\n")
    .trim();
}

/**
 * Lazily ensure a demo account exists in MongoDB with a real bcrypt password hash
 * and one sample resume ready for immediate ATS scoring and job matching.
 */
export async function ensureDemoUserInDatabase(
  account: DemoAccountDefinition
): Promise<UserDocument> {
  await connectToDatabase();

  let user = await UserModel.findOne({ email: account.email }).select(
    "+passwordHash"
  );

  if (!user) {
    const passwordHash = await hashPassword(account.password);
    user = await UserModel.create({
      name: account.name,
      email: account.email,
      passwordHash,
      provider: "credentials",
      themePreference: "system",
    });

    const sampleIndex = account.id === "demo-ml" ? 1 : 0;
    const template = PREVIEW_RESUMES[sampleIndex] ?? PREVIEW_RESUMES[0];

    try {
      await ResumeModel.create({
        userId: user._id,
        title: template.title,
        fileName: template.fileName,
        fileType: template.fileType,
        fileSizeBytes: template.fileSizeBytes,
        fileUrl: `demo://samples/${account.id}/${template.fileName}`,
        storagePublicId: null,
        extractedText: buildExtractedTextFromPreview(sampleIndex),
        parsedData: template.parsedData,
      });
    } catch {
      // Sample resume seeding is best-effort; user login continues cleanly
    }
  } else if (!user.passwordHash) {
    user.passwordHash = await hashPassword(account.password);
    await user.save();
  }

  return user;
}
