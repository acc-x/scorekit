import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import QuizPage from "./page";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/analytics", () => ({ captureQuizStarted: () => true }));
vi.mock("@/lib/questions", () => ({
  sections: [
    { id: "first", name: "First", description: "Choose an answer." },
    { id: "second", name: "Second", description: "Add context." },
  ],
  getQuestionsForSection: (section: string) => section === "first"
    ? [{
        id: "single",
        category: "diagnostic",
        inputType: "radio",
        text: "Which option?",
        options: [{ value: 1, label: "One" }, { value: 2, label: "Two" }],
      }]
    : [
        { id: "text", category: "context", inputType: "text", text: "Any details?" },
        { id: "optional", category: "context", inputType: "select", text: "Optional?", required: false },
      ],
  calculateScore: () => ({ percentage: 40 }),
  ACTIVE_TEMPLATE_ID: "synthetic",
  ACTIVE_TEMPLATE_VERSION: "1.0.0",
}));

afterEach(() => {
  sessionStorage.clear();
  push.mockClear();
});

const button = (name: RegExp) => screen.getByRole("button", { name });

function checkFocus(name: string, description: RegExp) {
  const heading = screen.getByRole("heading", { name });
  expect(heading).toHaveFocus();
  expect(heading).toHaveAccessibleDescription(description);
}

it("moves focus once per step, restores checked answers, and leaves edits undisturbed", () => {
  const { container } = render(<QuizPage />);
  checkFocus("First", /SECTION 1 OF 2/);
  fireEvent.click(button(/Continue/));
  checkFocus("Which option?", /Question 1 of 3/);
  expect(button(/Next/)).toBeDisabled();
  fireEvent.click(button(/Next/));
  checkFocus("Which option?", /Question 1 of 3/);

  const answer = screen.getByRole("radio", { name: "Two" });
  answer.focus();
  fireEvent.click(answer);
  expect(answer).toHaveFocus();
  expect(answer).toBeChecked();
  fireEvent.click(button(/Next/));
  checkFocus("Second", /SECTION 2 OF 2/);
  fireEvent.click(button(/Back/));
  checkFocus("Which option?", /Question 1 of 3/);
  expect(screen.getByRole("radio", { name: "Two", checked: true })).toBeInTheDocument();
  expect(container.querySelector('[aria-current="step"]')).toHaveTextContent("First");

  fireEvent.click(button(/Next/));
  fireEvent.click(button(/Continue/));
  checkFocus("Any details?", /Question 2 of 3/);
  const text = screen.getByRole("textbox", { name: "Any details?" });
  text.focus();
  fireEvent.change(text, { target: { value: "  " } });
  expect(button(/Next/)).toBeDisabled();
  fireEvent.change(text, { target: { value: "Sample" } });
  expect(text).toHaveFocus();
  expect(container.querySelector("[aria-live], [role=status]")).toBeNull();
  fireEvent.click(button(/Next/));
  checkFocus("Optional?", /Question 3 of 3/);
  expect(button(/Next/)).toBeEnabled();
  fireEvent.click(button(/Next/));
  expect(push).toHaveBeenCalledWith("/email");
  expect(JSON.parse(sessionStorage.getItem("scorekit_answers")!)).toEqual({ single: 2, text: "Sample" });
});
