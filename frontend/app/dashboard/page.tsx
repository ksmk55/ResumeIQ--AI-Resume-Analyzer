import { AppShell } from "@/components/layout/app-shell";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { requirePageAuth } from "@/lib/auth/session";
import { getDashboardAnalytics } from "@/services/database";
import type { DashboardAnalyticsData } from "@/types";

export const dynamic = "force-dynamic";

const EMPTY_ANALYTICS: DashboardAnalyticsData = {
  totalResumes: 0,
  totalAnalyses: 0,
  averageAtsScore: null,
  scoreDelta: null,
  totalJobMatches: 0,
  highestMatchScore: null,
  recentAnalyses: [],
  scoreHistory: [],
};

export default async function DashboardPage() {
  const authUser = await requirePageAuth("/dashboard");

  let analytics = EMPTY_ANALYTICS;
  let dbError = false;
  try {
    analytics = await getDashboardAnalytics(authUser.id);
  } catch {
    analytics = EMPTY_ANALYTICS;
    dbError = true;
  }

  return (
    <AppShell
      title="Dashboard"
      description="Overview of your uploaded resumes, heuristic scores, and job matches"
      user={{
        name: authUser.name,
        email: authUser.email,
        provider: authUser.provider,
      }}
    >
      <DashboardOverview
        analytics={analytics}
        userName={authUser.name}
        dbError={dbError}
      />
    </AppShell>
  );
}
