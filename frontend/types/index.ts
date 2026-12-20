export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorDetail;
}

export interface HealthStatus {
  status: "ok" | "degraded";
  service: string;
  version: string;
  timestamp: string;
  dependencies: {
    aiService: {
      configured: boolean;
      reachable: boolean;
      status: string;
    };
    database: {
      configured: boolean;
      connected: boolean;
      readyState: number;
    };
    auth: {
      configured: boolean;
    };
  };
}

export type ThemePreference = "light" | "dark" | "system";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  provider: "credentials" | "google";
  profileImage?: string | null;
  themePreference: ThemePreference;
  createdAt: string;
  updatedAt?: string;
}

export interface ParsedResumeData {
  fullName: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  summary: string | null;
  technicalSkills: string[];
  softSkills: string[];
  education: Array<{
    institution: string;
    degree: string;
    fieldOfStudy?: string;
    startDate?: string;
    endDate?: string;
  }>;
  experience: Array<{
    company: string;
    title: string;
    startDate?: string;
    endDate?: string;
    highlights: string[];
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
  }>;
  certifications: string[];
}

export interface ResumeRecord {
  id: string;
  title: string;
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  pageCount?: number;
  securityWarnings?: string[];
  parsedData: ParsedResumeData;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeOption {
  id: string;
  title: string;
  fileName: string;
  fileType: "pdf" | "docx";
  createdAt: string;
}

export interface SavedJobRecord {
  id: string;
  jobTitle: string;
  companyName: string;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  createdAt: string;
}

export interface ScoreBreakdownItem {
  category:
    | "structure"
    | "completeness"
    | "keywords"
    | "skills"
    | "experience"
    | "education"
    | "formatting"
    | "readability";
  label: string;
  score: number;
  maxScore: number;
  rationale: string;
}

export interface ImprovementRecommendation {
  id: string;
  section:
    | "Summary"
    | "Technical Skills"
    | "Work Experience"
    | "Projects"
    | "Achievement Statements"
    | "Keywords"
    | "Grammar & Clarity";
  priority: "high" | "medium" | "low";
  original: string;
  improved: string;
  reason: string;
}

export interface SkillGapRecommendation {
  skill: string;
  priority: "required" | "preferred";
  transferableFrom?: string;
  learningTopics: string[];
  practicalProject: string;
}

export interface AnalysisSummary {
  id: string;
  title: string;
  resumeId: string;
  resumeFileName: string;
  jobDescriptionId?: string;
  jobTitle?: string;
  companyName?: string;
  analysisType: "ats" | "job_match";
  overallScore: number;
  cosineSimilarity?: number;
  disclaimer?: string;
  scoreBreakdown: ScoreBreakdownItem[];
  matchedSkills: string[];
  partiallyMatchedSkills: string[];
  missingSkills: string[];
  extractedKeywords: string[];
  missingKeywords: string[];
  strengths: string[];
  weaknesses: string[];
  missingInformation: string[];
  securityWarnings?: string[];
  recommendations: ImprovementRecommendation[];
  skillGaps: SkillGapRecommendation[];
  experienceAlignment?: {
    score: number;
    summary: string;
  };
  educationAlignment?: {
    score: number;
    summary: string;
  };
  parsedData: ParsedResumeData;
  createdAt: string;
}

export interface ScoreHistoryPoint {
  date: string;
  atsScore: number | null;
  matchScore: number | null;
  label: string;
}

export interface DashboardAnalyticsData {
  totalResumes: number;
  totalAnalyses: number;
  averageAtsScore: number | null;
  scoreDelta: number | null;
  totalJobMatches: number;
  highestMatchScore: number | null;
  recentAnalyses: AnalysisSummary[];
  scoreHistory: ScoreHistoryPoint[];
}
