"use client";

import { useId, useState, type Ref } from "react";
import type {
  Question,
  ContextQuestion,
  DiagnosticQuestion,
  UnscoredOption,
} from "@scorekit/core";

// =============================================================================
// Types
// =============================================================================

export interface AnswerValue {
  questionId: string;
  value: number | string | string[];
}

interface QuestionCardProps {
  question: Question;
  onAnswer: (answer: AnswerValue) => void;
  value?: number | string | string[];
  pillarName?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  progressId?: string;
}

// =============================================================================
// Input Components
// =============================================================================

function SingleChoiceInput({
  question,
  labelledBy,
  selectedValue,
  onSelect,
}: {
  question: DiagnosticQuestion;
  labelledBy: string;
  selectedValue?: AnswerValue["value"];
  onSelect: (value: number | string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-required={question.required !== false}
      className={question.inputType === "choice" ? "grid sm:grid-cols-2 gap-4" : "space-y-3"}
    >
      {question.options.map((option) => {
        const value = "value" in option ? option.value : option.id;
        const checked = selectedValue === value;
        return (
          <label
            key={value}
            className={`flex gap-3 cursor-pointer px-4 py-3 sm:px-5 sm:py-4 rounded-lg border-2 transition-colors duration-150 ${
              checked
                ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-text-on-light)]"
                : "border-[var(--color-border)] bg-[var(--color-bg-surface)] hover:border-[var(--color-primary)]/50 text-[var(--color-text-on-light-secondary)]"
            }`}
          >
            <input
              className="mt-1 w-4 h-4 shrink-0"
              type="radio"
              name={labelledBy}
              value={value}
              checked={checked}
              onChange={() => onSelect(value)}
            />
            <span className="font-medium">
              {"id" in option && (
                <span className="block text-xs font-bold mb-2">Option {option.id.toUpperCase()}</span>
              )}
              {option.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function SelectInput({
  options,
  selectedValue,
  onSelect,
  labelledBy,
}: {
  labelledBy: string;
  options: UnscoredOption[];
  selectedValue?: string;
  onSelect: (value: string) => void;
}) {
  return (
    <select
      aria-labelledby={labelledBy}
      value={selectedValue || ""}
      onChange={(e) => onSelect(e.target.value)}
      className="w-full px-4 py-3 rounded-lg border-2 border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-on-light)] focus:border-[var(--color-primary)] focus:outline-none"
    >
      <option value="">Select an option...</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function MultiSelectInput({
  options,
  selectedValues,
  onSelect,
  labelledBy,
}: {
  labelledBy: string;
  options: UnscoredOption[];
  selectedValues: string[];
  onSelect: (values: string[]) => void;
}) {
  const toggleOption = (id: string) => {
    if (selectedValues.includes(id)) {
      onSelect(selectedValues.filter((v) => v !== id));
    } else {
      onSelect([...selectedValues, id]);
    }
  };

  return (
    <div role="group" aria-labelledby={labelledBy} className="space-y-3">
      {options.map((option) => (
        <label
          key={option.id}
          className={`flex items-center w-full px-4 py-3 sm:px-5 sm:py-4 rounded-lg border-2 cursor-pointer transition-all duration-150 ${
            selectedValues.includes(option.id)
              ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-text-on-light)]"
              : "border-[var(--color-border)] bg-[var(--color-bg-surface)] hover:border-[var(--color-primary)]/50 text-[var(--color-text-on-light-secondary)]"
          }`}
        >
          <input
            type="checkbox"
            checked={selectedValues.includes(option.id)}
            onChange={() => toggleOption(option.id)}
            className="w-5 h-5 rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
          />
          <span className="ml-3 font-medium">{option.label}</span>
        </label>
      ))}
    </div>
  );
}

function NumberInput({
  config,
  value,
  onChange,
  labelledBy,
}: {
  labelledBy: string;
  config?: ContextQuestion["numberConfig"];
  value?: number;
  onChange: (value: number | "") => void;
}) {
  const [localValue, setLocalValue] = useState(value?.toString() || "");

  return (
    <div className="flex items-center gap-2">
      {config?.unitPosition === "prefix" && config?.unit && (
        <span className="text-gray-500 font-medium">{config.unit}</span>
      )}
      <input
        type="number"
        aria-labelledby={labelledBy}
        value={localValue}
        onChange={(e) => {
          const { value, valueAsNumber, validity } = e.target;
          setLocalValue(value);
          onChange(validity.valid && Number.isFinite(valueAsNumber) ? valueAsNumber : "");
        }}
        min={config?.min}
        max={config?.max}
        step={config?.step}
        placeholder={config?.placeholder || "Enter a number"}
        className="flex-1 px-4 py-3 rounded-lg border-2 border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-on-light)] focus:border-[var(--color-primary)] focus:outline-none"
      />
      {config?.unitPosition === "suffix" && config?.unit && (
        <span className="text-gray-500 font-medium">{config.unit}</span>
      )}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  labelledBy,
}: {
  labelledBy: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  };

  return (
    <textarea
      aria-labelledby={labelledBy}
      value={value || ""}
      onChange={handleChange}
      placeholder={placeholder || "Type your answer..."}
      rows={4}
      className="w-full px-4 py-3 rounded-lg border-2 border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-on-light)] focus:border-[var(--color-primary)] focus:outline-none resize-none"
    />
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function QuestionCard({
  question,
  onAnswer,
  value,
  pillarName,
  headingRef,
  progressId,
}: QuestionCardProps) {
  const headingId = useId();
  const helpId = useId();
  const handleAnswer = (answerValue: number | string | string[]) => {
    onAnswer({ questionId: question.id, value: answerValue });
  };

  const renderInput = () => {
    if (question.category === "diagnostic") {
      return (
        <SingleChoiceInput
          question={question}
          labelledBy={headingId}
          selectedValue={value}
          onSelect={handleAnswer}
        />
      );
    }

    if (question.category === "context") {
      const cq = question as ContextQuestion;

      switch (cq.inputType) {
        case "radio":
        case "select":
          return (
            <SelectInput
              labelledBy={headingId}
              options={cq.options || []}
              selectedValue={value as string | undefined}
              onSelect={handleAnswer}
            />
          );

        case "multi-select":
          return (
            <MultiSelectInput
              labelledBy={headingId}
              options={cq.options || []}
              selectedValues={(value as string[]) || []}
              onSelect={handleAnswer}
            />
          );

        case "number":
        case "range":
          return (
            <NumberInput
              labelledBy={headingId}
              config={cq.numberConfig}
              value={value as number | undefined}
              onChange={handleAnswer}
            />
          );

        case "text":
          return (
            <TextInput
              labelledBy={headingId}
              value={value as string | undefined}
              onChange={handleAnswer}
            />
          );
      }
    }

    return <div className="text-red-500">Unknown input type</div>;
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      {pillarName && (
        <div className="section-label mb-2">
          {pillarName}
        </div>
      )}
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        aria-describedby={[progressId, question.helpText && helpId].filter(Boolean).join(" ") || undefined}
        className="section-heading mb-2"
      >
        {question.text}
      </h2>
      {question.helpText && (
        <p id={helpId} className="muted-text mb-6">{question.helpText}</p>
      )}
      {!question.helpText && <div className="mb-6" />}
      {renderInput()}
    </div>
  );
}
