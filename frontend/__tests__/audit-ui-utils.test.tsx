import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalysisReportView } from "@/components/analysis/analysis-report-view";
import { HistoryWorkspace } from "@/components/history/history-workspace";
import { JobMatchWorkspace } from "@/components/jobs/job-match-workspace";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { PREVIEW_ANALYSES, PREVIEW_RESUMES } from "@/lib/mock-data";
import { buildMarkdownReport } from "@/lib/reports";
import { getSafeCallbackPath } from "@/lib/utils";
import type { AnalysisSummary, SavedJobRecord } from "@/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>{ui}</ToastProvider>
    </ThemeProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Audit security & UI utilities", () => {
  it("sanitizes callbackUrl values to block open redirects", () => {
    expect(getSafeCallbackPath("/analysis?resumeId=1#score", "https://app.resumeiq.dev")).toBe(
      "/analysis?resumeId=1#score"
    );
    expect(
      getSafeCallbackPath("https://app.resumeiq.dev/jobs?resumeId=2", "https://app.resumeiq.dev")
    ).toBe("/jobs?resumeId=2");
    expect(getSafeCallbackPath("//evil.com/phish", "https://app.resumeiq.dev")).toBe(
      "/dashboard"
    );
    expect(getSafeCallbackPath("/\\evil.com", "https://app.resumeiq.dev")).toBe(
      "/dashboard"
    );
    expect(
      getSafeCallbackPath("https://evil.com/steal", "https://app.resumeiq.dev")
    ).toBe("/dashboard");
    expect(getSafeCallbackPath("javascript:alert(1)", "https://app.resumeiq.dev")).toBe(
      "/dashboard"
    );
  });

  it("builds comprehensive Markdown reports with job match & skill gap details", () => {
    const markdown = buildMarkdownReport(PREVIEW_ANALYSES[0]);
    expect(markdown).toContain("# ResumeIQ Analysis Report");
    expect(markdown).toContain("## Score Breakdown");
    expect(markdown).toContain("## Skills Coverage");
    expect(markdown).toContain("## Keyword Analysis");
    expect(markdown).toContain("## Role & Academic Alignment");
    expect(markdown).toContain("## Recommendations (Original -> Improved)");
    expect(markdown).toContain("## Skill Gaps & Practice Plan");
  });

  it("respects Dialog busy lock and closes via Escape when idle", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open onClose={onClose} title="Busy Dialog" busy>
        <p>Working...</p>
      </Dialog>
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={vi.fn()}
        title="Idle Confirm"
        description="Ready"
        busy={false}
      />
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("displays security warnings and isolates AI provider badges across reports", async () => {
    const reportA: AnalysisSummary = {
      ...PREVIEW_ANALYSES[0],
      id: "65f1a0000000000000000001",
      title: "Report Alpha",
      securityWarnings: ["Stripped prompt-injection text inside uploaded resume"],
    };
    const reportB: AnalysisSummary = {
      ...PREVIEW_ANALYSES[1],
      id: "65f1a0000000000000000002",
      title: "Report Beta",
      securityWarnings: [],
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            analysis: reportA,
            provider: "gemini",
            model: "gemini-2.5-flash",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = renderWithProviders(
      <AnalysisReportView analysis={reportA} />
    );

    expect(
      screen.getByText(/Stripped prompt-injection text inside uploaded resume/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /enhance with ai/i }));
    await waitFor(() => {
      expect(screen.getByText(/AI: gemini · gemini-2\.5-flash/i)).toBeInTheDocument();
    });

    rerender(
      <ThemeProvider>
        <ToastProvider>
          <AnalysisReportView analysis={reportB} />
        </ToastProvider>
      </ThemeProvider>
    );

    expect(screen.queryByText(/AI: gemini · gemini-2\.5-flash/i)).toBeNull();
  });

  it("keeps one checkbox per row in HistoryWorkspace and shows Compare legend", () => {
    renderWithProviders(<HistoryWorkspace initialAnalyses={PREVIEW_ANALYSES} />);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(PREVIEW_ANALYSES.length);

    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole("button", { name: /compare \(2\/2\)/i }));

    expect(screen.getAllByText("Analysis A").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Analysis B").length).toBeGreaterThanOrEqual(2);
  });

  it("supports loading and deleting Saved Job Descriptions in JobMatchWorkspace", async () => {
    const savedJob: SavedJobRecord = {
      id: "65f1b0000000000000000010",
      jobTitle: "Staff Frontend Architect",
      companyName: "Orbital Labs",
      description:
        "Design resilient Next.js architectures, accessibility patterns, and CI observability.",
      requiredSkills: ["TypeScript", "Next.js", "React"],
      preferredSkills: ["Playwright", "Tailwind CSS"],
      createdAt: "2026-01-15T10:00:00.000Z",
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { deleted: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(
      <JobMatchWorkspace
        initialResumes={[PREVIEW_RESUMES[0]]}
        initialJobs={[savedJob]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /^load$/i }));
    expect(screen.getByLabelText(/company name/i)).toHaveValue("Orbital Labs");
    expect(screen.getByLabelText(/job title/i)).toHaveValue("Staff Frontend Architect");
    expect(screen.getByLabelText(/required skills/i)).toHaveValue(
      "TypeScript, Next.js, React"
    );

    fireEvent.click(
      screen.getByRole("button", { name: /delete saved job staff frontend architect/i })
    );
    fireEvent.click(screen.getByRole("button", { name: /^delete job$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/jobs/${savedJob.id}`,
        expect.objectContaining({ method: "DELETE" })
      );
      expect(screen.queryByText(/Saved Job Descriptions/i)).toBeNull();
    });
  });
});
