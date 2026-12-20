import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { AnalysisReportView } from "@/components/analysis/analysis-report-view";
import { AtsAnalysisLauncher } from "@/components/analysis/ats-analysis-launcher";
import { LoginForm } from "@/components/auth/login-form";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { HistoryWorkspace } from "@/components/history/history-workspace";
import { JobMatchWorkspace } from "@/components/jobs/job-match-workspace";
import { ResumeUploadForm } from "@/components/resume/resume-upload-form";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { PREVIEW_ANALYSES, PREVIEW_RESUMES, PREVIEW_USER } from "@/lib/mock-data";

const pushMock = vi.fn();
const refreshMock = vi.fn();
const signInMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: {
      user: {
        id: PREVIEW_USER.id,
        name: PREVIEW_USER.name,
        email: PREVIEW_USER.email,
        provider: PREVIEW_USER.provider,
        themePreference: PREVIEW_USER.themePreference,
      },
      expires: "2099-01-01T00:00:00.000Z",
    },
    status: "authenticated",
    update: vi.fn().mockResolvedValue(null),
  }),
  signIn: (...args: unknown[]) => signInMock(...args),
  signOut: vi.fn().mockResolvedValue(undefined),
  SessionProvider: ({ children }: { children: React.ReactNode }) => children,
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>{ui}</ToastProvider>
    </ThemeProvider>
  );
}

describe("Phase 2/4 Interactive Workspaces", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
  it("filters analyses by search query, compares two, and persists deletion", async () => {
    const deleteFetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { deleted: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    renderWithProviders(<HistoryWorkspace initialAnalyses={PREVIEW_ANALYSES} />);

    const searchInput = screen.getByLabelText(/search analyses/i);
    fireEvent.change(searchInput, { target: { value: "Veritas" } });
    expect(screen.getByText(/ml platform backend/i)).toBeInTheDocument();
    expect(screen.queryByText(/baseline ats audit/i)).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    const checkboxes = screen.getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    const compareButton = screen.getByRole("button", { name: /compare \(2\/2\)/i });
    expect(compareButton).toBeEnabled();
    fireEvent.click(compareButton);
    expect(
      screen.getByRole("heading", { name: /compare analyses side by side/i })
    ).toBeInTheDocument();

    // Test persistent delete flow
    fireEvent.click(screen.getByRole("button", { name: `Delete ${PREVIEW_ANALYSES[0].title}` }));
    fireEvent.click(screen.getByRole("button", { name: /delete analysis/i }));

    await waitFor(() => {
      expect(deleteFetch).toHaveBeenCalledTimes(1);
    });
  });

  it("validates uploaded resume files and populates title", () => {
    const { container } = renderWithProviders(<ResumeUploadForm />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const validFile = new File(["%PDF-1.4"], "Jane_Doe_SWE.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    expect(screen.getByText("Jane_Doe_SWE.pdf")).toBeInTheDocument();
    expect(screen.getByLabelText(/resume title/i)).toHaveValue("Jane Doe SWE");
  });

  it("switches theme preference and gates account deletion on typing DELETE", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    );

    renderWithProviders(<SettingsWorkspace initialProfile={PREVIEW_USER} />);

    const darkButton = screen.getByRole("button", { name: /^dark$/i });
    fireEvent.click(darkButton);
    expect(darkButton).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: /delete account/i }));
    const confirmDelete = screen.getByRole("button", {
      name: /permanently delete/i,
    });
    expect(confirmDelete).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/type delete to confirm/i), {
      target: { value: "DELETE" },
    });
    expect(confirmDelete).toBeEnabled();
    vi.restoreAllMocks();
  });

  it("launches ATS compatibility audit from AtsAnalysisLauncher and redirects", async () => {
    pushMock.mockReset();
    refreshMock.mockReset();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            analysis: {
              id: "507f1f77bcf86cd799439011",
              title: "Full-Stack Resume — ATS Audit",
              overallScore: 81,
            },
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    renderWithProviders(<AtsAnalysisLauncher resumes={[PREVIEW_RESUMES[0]]} />);

    fireEvent.change(screen.getByLabelText(/target role/i), {
      target: { value: "Full-Stack Engineer" },
    });
    fireEvent.click(screen.getByRole("button", { name: /run ats score/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/analysis/507f1f77bcf86cd799439011");
    });
    vi.restoreAllMocks();
  });

  it("submits job description comparison from JobMatchWorkspace and displays match score", async () => {
    refreshMock.mockReset();

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            jobDescriptionId: "507f1f77bcf86cd799439022",
            cosineSimilarity: 0.44,
            analysis: {
              id: "507f1f77bcf86cd799439033",
              title: "Platform Engineer — Acme Match",
              resumeId: PREVIEW_RESUMES[0].id,
              resumeFileName: PREVIEW_RESUMES[0].fileName,
              jobTitle: "Platform Engineer",
              companyName: "Acme Corp",
              analysisType: "job_match",
              overallScore: 81,
              disclaimer: "Heuristic estimate.",
              scoreBreakdown: [],
              matchedSkills: ["TypeScript", "Docker"],
              partiallyMatchedSkills: ["Kubernetes"],
              missingSkills: ["AWS"],
              extractedKeywords: ["docker", "typescript"],
              missingKeywords: ["aws"],
              strengths: ["Matched TypeScript"],
              weaknesses: ["Missing AWS"],
              missingInformation: [],
              recommendations: [],
              skillGaps: [],
              experienceAlignment: { score: 80, summary: "2 roles matched." },
              educationAlignment: { score: 90, summary: "B.Tech CS." },
              parsedData: PREVIEW_RESUMES[0].parsedData,
              createdAt: "2026-12-05T15:40:00.000Z",
            },
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    renderWithProviders(<JobMatchWorkspace initialResumes={[PREVIEW_RESUMES[0]]} />);

    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: "Acme Corp" },
    });
    fireEvent.change(screen.getByLabelText(/job title/i), {
      target: { value: "Platform Engineer" },
    });
    fireEvent.change(screen.getByLabelText(/required skills/i), {
      target: { value: "TypeScript, Docker, AWS" },
    });
    fireEvent.change(screen.getByLabelText(/job description/i), {
      target: {
        value:
          "Seeking a Platform Engineer with TypeScript, Docker, Kubernetes, and AWS infrastructure experience for production workloads.",
      },
    });

    const submitBtn = screen.getByRole("button", { name: /calculate job match/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("heading", { name: "Platform Engineer" })
      ).toBeInTheDocument();
      expect(screen.getByText(/tf-idf cosine: 44%/i)).toBeInTheDocument();
      expect(screen.getByText("81")).toBeInTheDocument();
    });
  });

  it("enhances saved AnalysisReportView recommendations via POST /api/ai/recommendations", async () => {
    refreshMock.mockReset();

    const savedReport = {
      ...PREVIEW_ANALYSES[0],
      id: "507f1f77bcf86cd799439055",
      recommendations: [],
    };
    const enhancedReport = {
      ...savedReport,
      recommendations: [
        {
          id: "rec_1",
          section: "Summary" as const,
          priority: "high" as const,
          original: "Older summary",
          improved: "Tailored Full-Stack Engineer summary via Gemini.",
          reason: "Clarifies stack impact.",
        },
      ],
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            provider: "gemini",
            model: "gemini-2.0-flash",
            analysis: enhancedReport,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    renderWithProviders(<AnalysisReportView analysis={savedReport} />);

    fireEvent.click(screen.getByRole("button", { name: /enhance with ai/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/ai: gemini/i)).toBeInTheDocument();
      expect(
        screen.getByText(/ai recommendations \(1\)/i)
      ).toBeInTheDocument();
    });
  });

  it("renders real DashboardOverview KPIs and clean empty states", () => {
    renderWithProviders(
      <DashboardOverview
        analytics={{
          totalResumes: 2,
          totalAnalyses: 4,
          averageAtsScore: 79,
          scoreDelta: 11,
          totalJobMatches: 1,
          highestMatchScore: 84,
          recentAnalyses: [PREVIEW_ANALYSES[0]],
          scoreHistory: [
            { date: "Nov 28", atsScore: 68, matchScore: null, label: "Baseline" },
            { date: "Dec 04", atsScore: null, matchScore: 84, label: "Job Match" },
          ],
        }}
      />
    );

    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("79")).toBeInTheDocument();
    expect(screen.getByText(/\+11 pts since initial ats audit/i)).toBeInTheDocument();
    expect(screen.getByText(/highest match: 84\/100/i)).toBeInTheDocument();

    cleanup();
    renderWithProviders(
      <DashboardOverview
        analytics={{
          totalResumes: 0,
          totalAnalyses: 0,
          averageAtsScore: null,
          scoreDelta: null,
          totalJobMatches: 0,
          highestMatchScore: null,
          recentAnalyses: [],
          scoreHistory: [],
        }}
      />
    );

    expect(screen.getByText(/no scores yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no analyses recorded yet/i)).toBeInTheDocument();
  });

  it("fills credentials and signs in via quick demo account cards in LoginForm", async () => {
    pushMock.mockClear();
    refreshMock.mockClear();
    signInMock.mockReset();
    signInMock.mockResolvedValue({ ok: true, error: null });

    renderWithProviders(<LoginForm googleEnabled={false} demoEnabled />);

    const fillButton = screen.getByRole("button", {
      name: "Fill Full-Stack Developer credentials",
    });
    fireEvent.click(fillButton);

    const emailInput = document.getElementById("login-email") as HTMLInputElement;
    const passwordInput = document.getElementById(
      "login-password"
    ) as HTMLInputElement;

    await waitFor(() => {
      expect(emailInput.value).toBe("demo@resumeiq.dev");
      expect(passwordInput.value).toBe("DemoPass123!");
    });

    const demoLoginButton = screen.getByRole("button", {
      name: "Demo Sign In as Full-Stack Developer",
    });
    fireEvent.click(demoLoginButton);

    await waitFor(() => {
      expect(signInMock).toHaveBeenCalledWith("credentials", {
        email: "demo@resumeiq.dev",
        password: "DemoPass123!",
        redirect: false,
      });
      expect(pushMock).toHaveBeenCalledWith("/dashboard");
      expect(refreshMock).toHaveBeenCalled();
    });

    cleanup();
    renderWithProviders(<LoginForm googleEnabled={false} demoEnabled={false} />);
    expect(
      screen.queryByRole("button", {
        name: "Demo Sign In as Full-Stack Developer",
      })
    ).not.toBeInTheDocument();
  });
});
