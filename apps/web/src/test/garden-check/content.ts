import type { TemplateContent } from "@scorekit/core";

export const gardenCheckContent: TemplateContent = {
  meta: {
    templateId: "garden-check",
    templateName: "Garden check",
    reportTitle: "Clover Club garden report",
    version: "1.0.0",
  },
  brand: {
    name: "Clover Club",
    logoPath: "/globe.svg",
    colors: {
      primary: "#176147", text: "#162722", mutedText: "#48584e",
      background: "#ffffff", surface: "#f2faf5",
    },
  },
  landing: {
    headline: "How do you care for your garden?",
    subheadline: "Check two habits and choose one to practise.",
    ctaText: "Check my garden",
    timeEstimate: "1 minute",
  },
  report: {
    sectionHeadings: { pillarScores: "Your gardening habits" },
    pdfLabels: { overall: "GARDEN SCORE" },
  },
  bands: [
    { id: "seed", name: "Seed", minScore: 0, maxScore: 30 },
    { id: "sprout", name: "Sprout", minScore: 30, maxScore: 50 },
    { id: "rooted", name: "Rooted", minScore: 50, maxScore: 70 },
    { id: "flourishing", name: "Flourishing", minScore: 70, maxScore: 90 },
    { id: "mentor", name: "Mentor", minScore: 90, maxScore: 100 },
  ],
  bandIntros: {
    Seed: { headline: "Start with one pot", intro: "Pick a plant you see every day." },
    Sprout: { headline: "Build a routine", intro: "Choose a day to check your plants." },
    Rooted: { headline: "Keep a garden diary", intro: "Log changes as the seasons turn." },
    Flourishing: { headline: "Your garden is flourishing", intro: "Share one habit with a neighbour." },
    Mentor: { headline: "Bring others along", intro: "Host a session for new gardeners." },
  },
  pillarLabels: { care: "Plant care" },
  pillarInsights: {
    care: {
      low: { title: "Check the soil", insight: "Test for moisture before watering." },
      medium: { title: "Look for patterns", insight: "Track how fast each pot dries." },
      high: { title: "Show a friend", insight: "Explain how to spot a dry pot." },
    },
  },
  recommendations: {
    care: { headline: "Start a log", action: "Note the date you water.", detail: "Use a label on the pot." },
  },
  nextSteps: [{ title: "Return next week", description: "Check the soil again." }],
  cta: {
    headline: "Grow with Clover Club",
    body: "Read the club guide to container gardening.",
    buttonText: "Read the guide",
    url: "https://example.org/garden",
  },
  legal: { privacyPolicyUrl: "https://example.org/privacy" },
};
