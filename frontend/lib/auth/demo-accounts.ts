export interface DemoAccountDefinition {
  id: string;
  role: string;
  name: string;
  email: string;
  password: string;
  description: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccountDefinition[] = [
  {
    id: "demo-fullstack",
    role: "Full-Stack Developer",
    name: "Aarav Sharma (Demo)",
    email: "demo@resumeiq.dev",
    password: "DemoPass123!",
    description: "Preloaded with TypeScript, Next.js & FastAPI sample resume.",
  },
  {
    id: "demo-ml",
    role: "Python & AI Engineer",
    name: "Priya Nair (Demo)",
    email: "priya.demo@resumeiq.dev",
    password: "DemoPass123!",
    description: "Preloaded with Python, spaCy & Scikit-learn sample resume.",
  },
] as const;

export function isDemoLoginEnabled(): boolean {
  if (
    process.env.DISABLE_DEMO_LOGIN === "true" ||
    process.env.NEXT_PUBLIC_DISABLE_DEMO_LOGIN === "true"
  ) {
    return false;
  }

  if (process.env.NODE_ENV === "production") {
    return (
      process.env.ENABLE_DEMO_LOGIN === "true" ||
      process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true"
    );
  }

  return true;
}

export function findDemoAccountByEmail(
  email: string
): DemoAccountDefinition | undefined {
  const normalized = email.trim().toLowerCase();
  return DEMO_ACCOUNTS.find((account) => account.email === normalized);
}
