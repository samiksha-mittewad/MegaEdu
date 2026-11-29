import type { PublishedResult } from "./result-gallery";

// Explicitly requested fictional examples, separate from verified database records.
export const demoResults: PublishedResult[] = [
  { id: "demo-result-piyush", displayName: "Piyush Demo", result: "NEET · 637 / 720", college: "Demo Medical College", course: "MBBS", year: 2026, photoPath: "/results/demo-piyush.png", isDemo: true },
  { id: "demo-result-aditi", displayName: "Aditi Demo", result: "JEE Main · 98.4 percentile", college: "Demo Institute of Technology", course: "B.Tech · Computer Science", year: 2026, photoPath: "/results/demo-aditi.png", isDemo: true },
  { id: "demo-result-kabir", displayName: "Kabir Demo", result: "MHT-CET · 96.8 percentile", college: "Demo Engineering College", course: "B.Tech · Mechanical Engineering", year: 2025, photoPath: "/results/demo-kabir.png", isDemo: true },
];
