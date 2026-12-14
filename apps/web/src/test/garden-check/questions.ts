import type { Question, Section } from "@/lib/questions/types";

export const sections: Section[] = [
  {
    id: "care", type: "pillar", name: "Plant care",
    description: "Think about the last month.",
    questionIds: ["watering", "growth"],
  },
  {
    id: "experience", type: "context", name: "Your garden",
    description: "Tell us about a plant you grow.",
    questionIds: ["recent"],
  },
];

export const questions: Question[] = [
  {
    id: "watering", pillarId: "care", category: "diagnostic",
    questionType: "maturity", inputType: "radio",
    text: "How do you decide when to water?",
    options: [
      { value: 1, label: "I wait for plants to wilt" },
      { value: 2, label: "I water on a fixed day" },
      { value: 3, label: "I check the soil first" },
      { value: 4, label: "I adjust for soil and weather" },
      { value: 5, label: "I teach others to check soil moisture" },
    ],
  },
  {
    id: "growth", pillarId: "care", category: "diagnostic",
    questionType: "maturity", inputType: "radio",
    text: "How do you track growth?",
    options: [
      { value: 1, label: "I skip checks" },
      { value: 2, label: "I look for new leaves" },
      { value: 3, label: "I take weekly photos" },
      { value: 4, label: "I compare notes across seasons" },
      { value: 5, label: "I show others how to log growth" },
    ],
  },
  {
    id: "recent", category: "context", required: true,
    questionType: "demographics", inputType: "text",
    text: "Which plant did you last care for?",
  },
];
