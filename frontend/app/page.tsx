import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Check,
  Code2,
  Compass,
  FileCheck2,
  FileSearch,
  GraduationCap,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
} from "lucide-react";
import {
  AnalysisPreviewShowcase,
  FaqAccordion,
} from "@/components/landing/analysis-preview-showcase";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PREVIEW_ANALYSES } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const steps = [
  {
    step: "01",
    title: "Upload PDF or DOCX",
    description:
      "Drag and drop your resume. PyMuPDF and python-docx extract clean text while preserving section structure.",
    icon: Upload,
  },
  {
    step: "02",
    title: "NLP & Heuristic Audit",
    description:
      "spaCy parses contact details, skills, education, projects, and work history for an 8-part transparent score.",
    icon: FileSearch,
  },
  {
    step: "03",
    title: "Compare Job Descriptions",
    description:
      "Scikit-learn TF-IDF and cosine similarity evaluate required vs preferred skill coverage against any target role.",
    icon: Target,
  },
  {
    step: "04",
    title: "Apply Honest AI Rewrites",
    description:
      "Review side-by-side bullet improvements and skill-gap study plans without fabricated claims.",
    icon: Sparkles,
  },
];

const features = [
  {
    title: "Structured Resume Parser",
    description:
      "Extracts personal info, summary, technical & soft skills, education, work history, projects, and certifications.",
    icon: FileCheck2,
  },
  {
    title: "Transparent Heuristic Scoring",
    description:
      "0–100 score broken into 8 clear categories with exact weights and plain-English rationales.",
    icon: BarChart3,
  },
  {
    title: "TF-IDF & Cosine Job Matching",
    description:
      "Pinpoints matched skills, partial matches, missing keywords, and experience/education alignment.",
    icon: Briefcase,
  },
  {
    title: "Side-by-Side AI Rewrites",
    description:
      "Compare original resume text against sharpened AI phrasing—never inventing jobs, degrees, or metrics.",
    icon: Sparkles,
  },
  {
    title: "Actionable Skill-Gap Roadmaps",
    description:
      "Maps missing required skills to transferable experience, learning topics, and practical portfolio projects.",
    icon: Compass,
  },
  {
    title: "History, Comparisons & Export",
    description:
      "Search past analyses, compare two resume versions side by side, and download clean analysis reports.",
    icon: Layers,
  },
];

const audiences = [
  {
    title: "Fresh Graduates & Students",
    description:
      "Turn academic projects and internships into clear, quantified impact bullets tailored for entry-level hiring.",
    icon: GraduationCap,
  },
  {
    title: "Software & IT Engineers",
    description:
      "Verify stack keyword alignment across TypeScript, Python, cloud, and database requirements in seconds.",
    icon: Code2,
  },
  {
    title: "Career Switchers",
    description:
      "Identify transferable skills, close critical technical gaps with focused mini-projects, and track progress over iterations.",
    icon: Compass,
  },
];

const pricingTiers = [
  {
    name: "Starter",
    price: "$0",
    cadence: "forever",
    description: "Essential ATS diagnostics for active job seekers and students.",
    featured: false,
    cta: "Start Free",
    href: "/register?plan=starter",
    perks: [
      "Up to 3 resume uploads",
      "Transparent 8-category heuristic audit",
      "5 job description matches / month",
      "Markdown report download",
    ],
  },
  {
    name: "Pro",
    price: "$14",
    cadence: "/month",
    description: "Unlimited matching, AI bullet rewrites, and side-by-side comparisons.",
    featured: true,
    cta: "Go Pro",
    href: "/register?plan=pro",
    perks: [
      "Unlimited PDF & DOCX resume versions",
      "Unlimited TF-IDF job matching",
      "Side-by-side AI resume improvements",
      "Skill-gap project roadmaps & comparisons",
    ],
  },
  {
    name: "Career Teams",
    price: "$39",
    cadence: "/month",
    description: "Built for university career centers, bootcamps, and coaching cohorts.",
    featured: false,
    cta: "Contact Teams",
    href: "/register?plan=teams",
    perks: [
      "Up to 15 member seats (Preview)",
      "Shared job benchmark templates",
      "Cohort readiness analytics",
      "Priority support",
    ],
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-[var(--border)] bg-gradient-to-b from-[var(--secondary)]/60 via-[var(--background)] to-[var(--background)] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="default" className="px-3.5 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Powered Resume Intelligence · Next.js + FastAPI NLP
              </Badge>

              <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl">
                Make Your Resume{" "}
                <span className="text-[var(--primary)]">AI-Ready</span>
              </h1>

              <p className="mt-5 text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg">
                Upload your PDF or DOCX resume, inspect a transparent 8-factor
                compatibility heuristic, benchmark against real job descriptions
                with TF-IDF matching, and get honest side-by-side rewrite
                recommendations.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <Link
                  href="/resumes/upload"
                  className={buttonVariants({ size: "lg" })}
                >
                  <Upload className="h-4 w-4" />
                  Upload Resume
                </Link>
                <Link
                  href="/dashboard"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Explore Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[var(--muted-foreground)]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  Zero fabricated credentials
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-[var(--primary)]" />
                  PDF & DOCX up to 5 MB
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Transparent 0–100 breakdown
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="secondary">Workflow</Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                How ResumeIQ Works
              </h2>
              <p className="mt-3 text-sm text-[var(--muted-foreground)] sm:text-base">
                Deterministic document parsing and NLP scoring combined with
                structured LLM feedback in four clear steps.
              </p>
            </div>

            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.step} className="relative">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="font-mono text-xs font-bold text-[var(--muted-foreground)]">
                          {item.step}
                        </span>
                      </div>
                      <CardTitle className="mt-4 text-base">{item.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                        {item.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features Overview */}
        <section
          id="features"
          className="border-y border-[var(--border)] bg-[var(--muted)]/35 py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="secondary">Capabilities</Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Built for Real Technical Hiring Workflows
              </h2>
              <p className="mt-3 text-sm text-[var(--muted-foreground)] sm:text-base">
                Every score, keyword match, and improvement suggestion is backed by
                inspectable rules and verifiable resume evidence.
              </p>
            </div>

            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card
                    key={feature.title}
                    className="transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <CardHeader>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--secondary)] text-[var(--secondary-foreground)]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <CardTitle className="mt-3 text-base">{feature.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                        {feature.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Analysis Preview */}
        <section id="preview" className="py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="mb-10 text-center">
              <Badge variant="secondary">Analysis Preview</Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Inspect Every Point Behind Your Score
              </h2>
              <p className="mt-3 text-sm text-[var(--muted-foreground)] sm:text-base">
                Explore the breakdown, matched vs missing skills, and fact-preserving
                side-by-side improvements.
              </p>
            </div>

            <AnalysisPreviewShowcase analysis={PREVIEW_ANALYSES[0]} />
          </div>
        </section>

        {/* Benefits / Target Users */}
        <section className="border-y border-[var(--border)] bg-[var(--muted)]/35 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="secondary">Who It Helps</Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Tailored Guidance at Every Career Stage
              </h2>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {audiences.map((aud) => {
                const Icon = aud.icon;
                return (
                  <Card key={aud.title}>
                    <CardHeader>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <CardTitle className="mt-3 text-base">{aud.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                        {aud.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="secondary">Pricing</Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Simple, Transparent Plans
              </h2>
              <p className="mt-3 text-sm text-[var(--muted-foreground)] sm:text-base">
                Start free with transparent ATS diagnostics — all core workspace
                features are currently unlocked for preview and testing.
              </p>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {pricingTiers.map((tier) => (
                <Card
                  key={tier.name}
                  className={cn(
                    "flex flex-col justify-between",
                    tier.featured &&
                      "border-[var(--primary)] ring-1 ring-[var(--primary)]"
                  )}
                >
                  <div>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle>{tier.name}</CardTitle>
                        {tier.featured ? <Badge>Most Popular</Badge> : null}
                      </div>
                      <div className="mt-4 flex items-baseline gap-1">
                        <span className="text-4xl font-extrabold">{tier.price}</span>
                        <span className="text-sm text-[var(--muted-foreground)]">
                          {tier.cadence}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                        {tier.description}
                      </p>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2.5 text-sm">
                        {tier.perks.map((perk) => (
                          <li key={perk} className="flex items-start gap-2.5">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </div>

                  <div className="p-6 pt-0">
                    <Link
                      href={tier.href}
                      className={cn(
                        buttonVariants({
                          variant: tier.featured ? "default" : "outline",
                        }),
                        "w-full"
                      )}
                    >
                      {tier.cta}
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-[var(--border)] bg-[var(--muted)]/35 py-20"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <div className="mb-10 text-center">
              <Badge variant="secondary">FAQ</Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Frequently Asked Questions
              </h2>
            </div>
            <FaqAccordion />
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
