"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { sections, getQuestionsForSection, calculateScore, ACTIVE_TEMPLATE_ID, ACTIVE_TEMPLATE_VERSION } from "@/lib/questions";
import { useLocalDemo } from "@/components/LocalDemo";
import { captureQuizStarted } from "@/lib/analytics";
import { QuestionCard, type AnswerValue } from "@/components/QuestionCard";
import { PillarIntro } from "@/components/PillarIntro";
import { SectionProgress } from "@/components/SectionProgress";
import { buildTestAnswersForCurrentTemplate } from "@/lib/test-data/quizTestAnswers";

type FlowStep =
  | { type: "intro"; sectionIndex: number }
  | { type: "question"; sectionIndex: number; questionIndex: number };

export default function QuizPage() {
  const router = useRouter();
  const demo = useLocalDemo();
  const [currentStep, setCurrentStep] = useState<FlowStep>({ type: "intro", sectionIndex: 0 });
  const [answers, setAnswers] = useState<Record<string, number | string | string[]>>({});
  const [completedSections, setCompletedSections] = useState<Set<string>>(new Set());
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const quizStartCapturedRef = useRef(false);

  useEffect(() => {
    // One focus change announces both the heading and its progress description.
    // Answer edits leave focus and the scroll position alone.
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    headingRef.current?.focus();
  }, [currentStep]);

  // Build flat list of all questions with section context
  const sectionQuestions = useMemo(() => {
    return sections.map((section) => ({
      section,
      questions: getQuestionsForSection(section.id),
    }));
  }, []);

  const currentSection = sections[currentStep.sectionIndex];
  const currentSectionQuestions = sectionQuestions[currentStep.sectionIndex]?.questions || [];

  // Calculate progress for SectionProgress component
  const progressSections = sections.map((s) => ({
    id: s.id,
    name: s.name,
    completed: completedSections.has(s.id),
  }));

  const handleIntroComplete = () => {
    if (!demo && currentStep.sectionIndex === 0 && !quizStartCapturedRef.current) {
      if (captureQuizStarted(ACTIVE_TEMPLATE_ID)) {
        quizStartCapturedRef.current = true;
      }
    }
    // Move from intro to first question of this section
    setCurrentStep({ type: "question", sectionIndex: currentStep.sectionIndex, questionIndex: 0 });
  };

  // Store answer without auto-advancing (for multi-select, text)
  const handleAnswerUpdate = (answer: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [answer.questionId]: answer.value }));
  };

  // Manual advance (for multi-select, text via Next button)
  const handleManualNext = () => {
    if (canAdvance) advanceToNext(answers);
  };

  const advanceToNext = (currentAnswers: Record<string, number | string | string[]>) => {
    if (currentStep.type !== "question") return;

    const { sectionIndex, questionIndex } = currentStep;
    const isLastQuestionInSection = questionIndex === currentSectionQuestions.length - 1;
    const isLastSection = sectionIndex === sections.length - 1;

    if (isLastQuestionInSection) {
      // Mark section complete
      setCompletedSections((prev) => new Set([...prev, currentSection.id]));

      if (isLastSection) {
        // All done - calculate and navigate
        const result = calculateScore(currentAnswers as Record<string, number>);
        sessionStorage.setItem("scorekit_answers", JSON.stringify(currentAnswers));
        sessionStorage.setItem("scorekit_result", JSON.stringify({ result, templateId: ACTIVE_TEMPLATE_ID, templateVersion: ACTIVE_TEMPLATE_VERSION }));
        // A newly completed quiz starts a new submission; gate retries keep its ID.
        sessionStorage.removeItem("scorekit_submission");
        router.push("/email");
      } else {
        // Move to next section intro
        setCurrentStep({ type: "intro", sectionIndex: sectionIndex + 1 });
      }
    } else {
      // Move to next question in section
      setCurrentStep({ type: "question", sectionIndex, questionIndex: questionIndex + 1 });
    }
  };

  // Determine if current question needs manual Next button
  const currentQuestion = currentStep.type === "question" 
    ? currentSectionQuestions[currentStep.questionIndex] 
    : null;
  
  // Check if current question has a valid answer
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const currentQuestionHasAnswer = typeof currentAnswer === "string"
    ? currentAnswer.trim().length > 0
    : Array.isArray(currentAnswer) ? currentAnswer.length > 0 : Number.isFinite(currentAnswer);
  // Optional questions (required: false) can be skipped without an answer.
  const canAdvance = currentQuestionHasAnswer || currentQuestion?.required === false;

  const handleBack = () => {
    if (currentStep.type === "question" && currentStep.questionIndex > 0) {
      // Go back within section
      setCurrentStep({ ...currentStep, questionIndex: currentStep.questionIndex - 1 });
    } else if (currentStep.type === "question" && currentStep.questionIndex === 0) {
      // Go back to intro
      setCurrentStep({ type: "intro", sectionIndex: currentStep.sectionIndex });
    } else if (currentStep.type === "intro" && currentStep.sectionIndex > 0) {
      // Go back to last question of previous section
      const prevSectionQuestions = sectionQuestions[currentStep.sectionIndex - 1]?.questions || [];
      setCurrentStep({
        type: "question",
        sectionIndex: currentStep.sectionIndex - 1,
        questionIndex: prevSectionQuestions.length - 1,
      });
    }
  };

  const canGoBack =
    (currentStep.type === "question") ||
    (currentStep.type === "intro" && currentStep.sectionIndex > 0);

  const handleFillTestDataAndSubmit = () => {
    const testAnswers = buildTestAnswersForCurrentTemplate();
    setAnswers(testAnswers);

    // Reuse existing completion path: calculate score, stash to sessionStorage, go to email step
    const result = calculateScore(testAnswers as Record<string, number>);
    sessionStorage.setItem("scorekit_answers", JSON.stringify(testAnswers));
    sessionStorage.setItem("scorekit_result", JSON.stringify({ result, templateId: ACTIVE_TEMPLATE_ID, templateVersion: ACTIVE_TEMPLATE_VERSION }));
    sessionStorage.removeItem("scorekit_submission");
    router.push("/email");
  };

  // Calculate total progress
  const totalQuestions = sectionQuestions.reduce((sum, sq) => sum + sq.questions.length, 0);
  const questionsBeforeCurrentSection = sectionQuestions
    .slice(0, currentStep.sectionIndex)
    .reduce((sum, sq) => sum + sq.questions.length, 0);
  const currentQuestionNumber =
    currentStep.type === "question"
      ? questionsBeforeCurrentSection + currentStep.questionIndex + 1
      : questionsBeforeCurrentSection;

  return (
    <div className="page-bg flow-shell quiz-flow">
      <div className="flow-panel">
        <div className="flow-panel-header">
          {demo && <p className="text-center text-sm mb-2">Local demo · Use sample answers only</p>}
          <SectionProgress
            sections={progressSections}
            currentSectionId={currentSection.id}
            className="mb-0"
          />
          {currentStep.type === "question" && (
            <div id="question-progress" className="text-center muted-text mt-2">
              Question {currentQuestionNumber} of {totalQuestions}
            </div>
          )}
        </div>

        <div className="flow-panel-body" ref={bodyRef}>
          {currentStep.type === "intro" ? (
            <PillarIntro
              headingRef={headingRef}
              pillarName={currentSection.name}
              pillarDescription={currentSection.description}
              questionCount={currentSectionQuestions.length}
              pillarNumber={currentStep.sectionIndex + 1}
              totalPillars={sections.length}
              wrapInCard={false}
            />
          ) : (
            <QuestionCard
              key={currentSectionQuestions[currentStep.questionIndex].id}
              headingRef={headingRef}
              progressId="question-progress"
              question={currentSectionQuestions[currentStep.questionIndex]}
              value={answers[currentSectionQuestions[currentStep.questionIndex]?.id]}
              onAnswer={handleAnswerUpdate}
              pillarName={currentSection.name}
            />
          )}
        </div>

        <div className="flow-panel-footer">
          <div className="flow-panel-footer-inner">
            <div className="flow-actions">
              {canGoBack && (
                <button onClick={handleBack} className="btn-ghost">
                  ← Back
                </button>
              )}
            </div>
            <div className="flow-actions">
              {process.env.NODE_ENV === "development" && (
                <button
                  type="button"
                  onClick={handleFillTestDataAndSubmit}
                  className="btn-ghost mr-2"
                >
                  Fill test data &amp; submit
                </button>
              )}
              {currentStep.type === "intro" ? (
                <button onClick={handleIntroComplete} className="btn-primary">
                  Continue →
                </button>
              ) : (
                <button
                  onClick={handleManualNext}
                  disabled={!canAdvance}
                  className="btn-primary"
                >
                  Next →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
