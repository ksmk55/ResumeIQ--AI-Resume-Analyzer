import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import LandingPage from "@/app/page";

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>{ui}</ToastProvider>
    </ThemeProvider>
  );
}

describe("LandingPage (Phase 2)", () => {
  it("renders hero heading, upload CTA, sections, and interactive preview tabs", () => {
    renderWithProviders(<LandingPage />);

    expect(
      screen.getByRole("heading", { name: /make your resume ai-ready/i })
    ).toBeInTheDocument();

    const uploadLinks = screen.getAllByRole("link", { name: /upload resume/i });
    expect(uploadLinks.length).toBeGreaterThan(0);

    expect(
      screen.getByRole("heading", { name: /how resumeiq works/i })
    ).toBeInTheDocument();

    // Switch preview tabs
    fireEvent.click(screen.getByRole("tab", { name: /skill match & gaps/i }));
    expect(screen.getByText(/matched skills \(9\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /ai side-by-side diff/i }));
    expect(screen.getAllByText(/ai-improved/i).length).toBeGreaterThan(0);
  });
});
