import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import QuizPage from './page';
import { EmailGatePage } from '../email/EmailGatePage';

const push = vi.hoisted(() => vi.fn());
const posthogMock = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn() }));
vi.mock('posthog-js', () => ({ default: posthogMock }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/questions', () => ({
  sections: [{ id: 'qa', name: 'QA', description: 'Synthetic' }],
  getQuestionsForSection: () => [{ id: 'qa-question', required: true }],
  calculateScore: () => ({ percentage: 60 }),
  ACTIVE_TEMPLATE_ID: 'ai-readiness', ACTIVE_TEMPLATE_VERSION: '1.0.0',
}));
vi.mock('@/lib/test-data/quizTestAnswers', () => ({ buildTestAnswersForCurrentTemplate: () => ({ 'qa-question': 3 }) }));
vi.mock('@/components/QuestionCard', () => ({ QuestionCard: ({ onAnswer }: { onAnswer: (answer: { questionId: string; value: number }) => void }) => <button onClick={() => onAnswer({ questionId: 'qa-question', value: 3 })}>Synthetic answer</button> }));
const fetchMock = vi.fn();
async function submitGate() {
  fireEvent.change(screen.getByLabelText(/Your name/), { target: { value: 'QA' } });
  fireEvent.change(screen.getByLabelText(/Work email/), { target: { value: 'qa@example.com' } });
  fireEvent.change(screen.getByLabelText(/Company \*/), { target: { value: 'Synthetic' } });
  fireEvent.change(screen.getByLabelText(/Role/), { target: { value: 'QA' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'example.com' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.submit(screen.getByRole('button', { name: 'Create report' }).closest('form')!);
  await waitFor(() => expect(push).toHaveBeenCalledWith('/report/qa-token'));
}
const gate = <EmailGatePage heading="Report" subheading="Details" ctaText="Create report" templateId="ai-readiness" templateVersion="1.0.0" privacyPolicyUrl="https://example.com/privacy" />;
beforeEach(() => {
  cleanup(); vi.clearAllMocks(); sessionStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_WEBHOOK_URL', '');
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_KEY', 'phc_test');
  vi.stubGlobal('fetch', fetchMock);
  Element.prototype.scrollTo = vi.fn();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ token: 'qa-token', report: { token: 'qa-token' , answers: {}, result: {percentage: 60, band: "Progressing", pillarScores: {}} } }) });
  sessionStorage.setItem('scorekit_answers', JSON.stringify({ 'qa-question': 3 }));
  sessionStorage.setItem('scorekit_result', JSON.stringify({ templateId: 'ai-readiness', templateVersion: '1.0.0', result: { percentage: 60 } }));
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe('new quiz submission scope', () => {
  it.each(['questionnaire', 'development test data'])('creates a new reference after identical %s completion', async (path) => {
    render(gate); await submitGate();
    const first = JSON.parse(fetchMock.mock.calls[0][1].body);
    cleanup(); push.mockClear(); posthogMock.capture.mockClear();
    if (path === 'development test data') vi.stubEnv('NODE_ENV', 'development');
    render(<QuizPage />);
    if (path === 'questionnaire') {
      fireEvent.click(screen.getByRole('button', { name: 'Continue →' }));
      expect(posthogMock.capture).toHaveBeenCalledWith('quiz_started', expect.objectContaining({ template_id: 'ai-readiness' }));
      fireEvent.click(screen.getByRole('button', { name: '← Back' }));
      fireEvent.click(screen.getByRole('button', { name: 'Continue →' }));
      expect(posthogMock.capture).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Synthetic answer' }));
      fireEvent.click(screen.getByRole('button', { name: 'Next →' }));
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Fill test data & submit' }));
    }
    expect(push).toHaveBeenCalledWith('/email');
    cleanup(); push.mockClear(); fetchMock.mockClear();
    render(gate); await submitGate();
    const second = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(second.submissionId).not.toBe(first.submissionId);
    expect({ ...second, submissionId: first.submissionId }).toEqual(first);
  });
});
