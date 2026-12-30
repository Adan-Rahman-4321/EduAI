'use client';

import { useState } from 'react';
import {
  Target, CheckCircle2, XCircle, BrainCircuit,
  Activity, Loader2, RefreshCw, ChevronRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { renderInlineMarkdown, renderMarkdown } from '@/lib/markdown';
import { auth } from '@/lib/firebase/config';

interface QuizQuestion {
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  difficulty: string;
}

/** Inline markdown span */
function MD({ text, className }: { text: string; className?: string }) {
  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(text) }}
    />
  );
}

/** Block markdown div */
function MDBlock({ text, className }: { text: string; className?: string }) {
  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Answer matching helper
//
// AI correct_answer can be any of these formats:
//   "B: 20 N"  |  "B"  |  "20 N"  |  "b"  |  "option B"
//
// Strategy (in order, first match wins):
//   1. Strip "A:" / "B." / "C) " prefix from BOTH sides, then exact compare
//   2. If correct_answer is a single letter (A-D), compare it to the
//      option's positional letter (A=idx 0, B=idx 1 …)
//   3. If correct_answer is the full option text verbatim → exact match
//
// We deliberately avoid substring matching because short answers like
// "B" or "12 N" can appear inside other options and cause false positives.
// ─────────────────────────────────────────────────────────────────────────────
function stripLabel(s: string): string {
  return s.trim().toLowerCase().replace(/^[a-d][):.]\s*/i, '').replace(/\s+/g, ' ').trim();
}

function isMatch(option: string, correctAnswer: string, optionIndex: number): boolean {
  if (!option || !correctAnswer) return false;

  const ca    = correctAnswer.trim();
  const caLow = ca.toLowerCase();

  // 1. Single-letter answer: "A" / "b" / "C"
  const singleLetter = caLow.match(/^([a-d])$/);
  if (singleLetter) {
    const expectedIndex = singleLetter[1].charCodeAt(0) - 97; // 'a'=0, 'b'=1 …
    return optionIndex === expectedIndex;
  }

  // 2. "Option A" / "option B" style
  const optionWord = caLow.match(/^option\s+([a-d])$/);
  if (optionWord) {
    const expectedIndex = optionWord[1].charCodeAt(0) - 97;
    return optionIndex === expectedIndex;
  }

  // 3. Strip label from both sides and exact-compare
  const strippedOpt = stripLabel(option);
  const strippedCA  = stripLabel(ca);
  if (strippedOpt === strippedCA) return true;

  // 4. Full verbatim match (no stripping)
  if (option.trim() === ca) return true;

  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function SmartQuizGenerator({ language, onQuizComplete }: { language: 'EN' | 'UR'; onQuizComplete?: () => void }) {
  const isUrdu = language === 'UR';

  const [currentStep, setCurrentStep] = useState<'config' | 'quiz' | 'results'>('config');
  const [subject, setSubject]         = useState('Physics');
  const [topic, setTopic]             = useState('');
  const [difficulty, setDifficulty]   = useState('medium');
  const [questionCount, setQuestionCount] = useState(10);
  const [isGenerating, setIsGenerating]   = useState(false);

  const [questions, setQuestions]               = useState<QuizQuestion[]>([]);
  const [savedQuizId, setSavedQuizId]           = useState<string | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers]   = useState<Record<number, string>>({});
  const [showExplanation, setShowExplanation]   = useState(false);
  const [score, setScore]                       = useState(0);

  // ── Auth helper ────────────────────────────────────────────────────────────
  async function authHeaders(): Promise<Record<string, string>> {
    const user = auth.currentUser;
    if (!user) return { 'Content-Type': 'application/json' };
    const token = await user.getIdToken();
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  }

  // ── Generate quiz ──────────────────────────────────────────────────────────
  const generateQuiz = async () => {
    if (!topic.trim()) {
      toast.error(isUrdu ? 'براہ کرم موضوع درج کریں' : 'Please enter a topic');
      return;
    }
    setIsGenerating(true);
    try {
      const user    = auth.currentUser;
      const headers = await authHeaders();

      const res = await fetch('/api/quizzes', {
        method:  'POST',
        headers,
        body: JSON.stringify({
          generate:      true,
          student_id:    user?.uid ?? 'demo-student',
          subject,
          topic,
          questionCount,
          difficulty,
          questionType:  'mcq',
          language,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Quiz generation failed');
      }

      const data = await res.json();

      if (data.questions && data.questions.length > 0) {
        setQuestions(data.questions);
        setSavedQuizId(data.quiz_id ?? null);
        setCurrentQuestionIndex(0);
        setSelectedAnswers({});
        setShowExplanation(false);
        setScore(0);
        setCurrentStep('quiz');
        toast.success(
          isUrdu
            ? `${data.questions.length} سوالات تیار!`
            : `${data.questions.length} questions ready!`
        );
      } else {
        throw new Error('No questions returned');
      }
    } catch (e: any) {
      console.error('[Quiz]', e.message);
      toast.error(isUrdu ? `خرابی: ${e.message}` : `Error: ${e.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  // ── Answer selection ───────────────────────────────────────────────────────
  const handleAnswerSelect = (answer: string, optIdx: number) => {
    if (selectedAnswers[currentQuestionIndex] !== undefined) return; // already answered

    const correct = isMatch(answer, questions[currentQuestionIndex]?.correct_answer, optIdx);
    const nextAnswers = { ...selectedAnswers, [currentQuestionIndex]: answer };
    setSelectedAnswers(nextAnswers);
    const nextScore = correct ? score + 1 : score;
    if (correct) setScore(nextScore);
    setShowExplanation(true);
  };

  // ── Next question / finish ─────────────────────────────────────────────────
  const handleNext = () => {
    setShowExplanation(false);
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(i => i + 1);
    } else {
      // Recount from selectedAnswers to avoid any stale state
      const finalScore = questions.reduce((acc, q, idx) => {
        const ans    = selectedAnswers[idx] ?? '';
        const optIdx = q.options.indexOf(ans);
        return acc + (isMatch(ans, q.correct_answer, optIdx) ? 1 : 0);
      }, 0);
      finishQuiz(finalScore);
    }
  };

  // ── Save result + update progress ─────────────────────────────────────────
  const finishQuiz = async (finalScore: number) => {
    setCurrentStep('results');
    setScore(finalScore); // sync display score with recount

    const total = questions.length;

    try {
      const headers = await authHeaders();
      const user    = auth.currentUser;
      if (!user) return;

      // 1. PATCH quiz record with final score (if we got an id back)
      if (savedQuizId) {
        await fetch('/api/quizzes', {
          method:  'PATCH',
          headers,
          body:    JSON.stringify({ id: savedQuizId, score: finalScore }),
        }).catch(() => {});
      }

      // 2. POST a new quiz record with score (covers the generate-and-forget path)
      await fetch('/api/quizzes', {
        method:  'POST',
        headers,
        body: JSON.stringify({
          student_id:      user.uid,
          subject,
          topic,
          content:         JSON.stringify(questions),
          score:           finalScore,
          total_questions: total,
        }),
      }).catch(() => {});

      // 3. POST progress update so the dashboard mastery chart refreshes
      const pct = total > 0 ? Math.round((finalScore / total) * 100) : 0;
      await fetch('/api/progress', {
        method:  'POST',
        headers,
        body: JSON.stringify({
          subject,
          topic,
          mastery_percentage: pct,
          score:              finalScore,
          total_questions:    total,
        }),
      }).catch(() => {});

      // Notify parent (StudentTabs) so dashboard re-fetches
      onQuizComplete?.();

    } catch (e) {
      console.warn('[Quiz] finishQuiz save error:', e);
    }
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const currentQuestion = questions[currentQuestionIndex];
  const selectedAnswer  = selectedAnswers[currentQuestionIndex];

  // ─────────────────────────────────────────────────────────────────────────
  // VIEW: Config
  // ─────────────────────────────────────────────────────────────────────────
  if (currentStep === 'config') {
    return (
      <div className="flex flex-col h-full items-center justify-center p-4">
        <div className="w-full max-w-2xl glass-card p-8 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
          <div className="w-16 h-16 rounded-2xl bg-sky-500/20 flex items-center justify-center mb-6 neon-border-blue">
            <Target className="w-8 h-8 text-sky-400" />
          </div>
          <h2 className={`text-2xl font-bold text-white mb-2 ${isUrdu ? 'font-urdu' : ''}`}>
            {isUrdu ? 'سمارٹ تشخیصی کوئز' : 'Smart Diagnostic Quiz'}
          </h2>
          <p className={`text-slate-400 mb-8 max-w-md ${isUrdu ? 'font-urdu' : ''}`}>
            {isUrdu
              ? 'AI آپ کی کمزور جگہوں کی بنیاد پر ایک adaptive ٹیسٹ بنائے گا۔'
              : 'Generate an adaptive test calibrated to FBISE and PTB standards.'}
          </p>

          <div className="grid grid-cols-1 gap-4 w-full mb-6">
            <div className="p-4 rounded-xl border border-slate-700/50 bg-slate-800/30 text-left">
              <h4 className="font-semibold text-slate-200 mb-2">{isUrdu ? 'مضمون' : 'Subject'}</h4>
              <select
                value={subject}
                onChange={e => setSubject(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-sm text-slate-300 focus:outline-none focus:border-sky-500"
              >
                {['Physics','Mathematics','Chemistry','Biology','Urdu','English'].map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="p-4 rounded-xl border border-slate-700/50 bg-slate-800/30 text-left">
              <h4 className="font-semibold text-slate-200 mb-2">{isUrdu ? 'موضوع' : 'Topic'}</h4>
              <input
                type="text"
                value={topic}
                onChange={e => setTopic(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && generateQuiz()}
                placeholder={isUrdu ? 'مثال: نیوٹن کے قوانین' : "e.g., Newton's Laws"}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-sm text-slate-300 focus:outline-none focus:border-sky-500 placeholder:text-slate-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-700/50 bg-slate-800/30 text-left">
                <h4 className="font-semibold text-slate-200 mb-2">{isUrdu ? 'دشواری' : 'Difficulty'}</h4>
                <select
                  value={difficulty}
                  onChange={e => setDifficulty(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-sm text-slate-300 focus:outline-none focus:border-sky-500"
                >
                  <option value="easy">{isUrdu ? 'آسان' : 'Easy'}</option>
                  <option value="medium">{isUrdu ? 'درمیانی' : 'Medium'}</option>
                  <option value="hard">{isUrdu ? 'مشکل' : 'Hard'}</option>
                </select>
              </div>
              <div className="p-4 rounded-xl border border-slate-700/50 bg-slate-800/30 text-left">
                <h4 className="font-semibold text-slate-200 mb-2">{isUrdu ? 'سوالات' : 'Questions'}</h4>
                <input
                  type="number"
                  min="3"
                  max="20"
                  value={questionCount}
                  onChange={e => setQuestionCount(parseInt(e.target.value) || 10)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-sm text-slate-300 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          <button
            onClick={generateQuiz}
            disabled={isGenerating}
            className={`px-8 py-3 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-bold transition-all shadow-[0_0_20px_rgba(14,165,233,0.4)] flex items-center gap-2 ${isGenerating ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            {isGenerating ? (
              <><Loader2 className="w-5 h-5 animate-spin" />{isUrdu ? 'تیار ہو رہا ہے...' : 'Generating...'}</>
            ) : (
              <><BrainCircuit className="w-5 h-5" />{isUrdu ? 'کوئز شروع کریں' : 'Generate & Start Quiz'}</>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // VIEW: Quiz
  // ─────────────────────────────────────────────────────────────────────────
  if (currentStep === 'quiz' && currentQuestion) {
    const progress = (currentQuestionIndex / questions.length) * 100;

    return (
      <div className="flex flex-col h-full p-4 animate-in fade-in duration-300">
        {/* Progress bar */}
        <div className="w-full bg-slate-800 rounded-full h-1.5 mb-4">
          <div
            className="bg-sky-500 h-1.5 rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            <span className="font-mono font-bold text-sky-400">{currentQuestionIndex + 1}</span>
            <span>/ {questions.length}</span>
            <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-xs capitalize">
              {currentQuestion.difficulty}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
            <Activity className="w-3.5 h-3.5" />
            {isUrdu ? `اسکور: ${score}` : `Score: ${score}`}
          </div>
        </div>

        <div className="flex-1 flex flex-col glass-card p-6 sm:p-8 overflow-y-auto">
          {/* Question */}
          <div className={`text-base sm:text-lg font-medium text-white mb-6 leading-relaxed ${isUrdu ? 'text-right font-urdu' : ''}`}>
            <MDBlock text={currentQuestion.question} />
          </div>

          {/* Options */}
          <div className="flex flex-col gap-3">
            {currentQuestion.options.map((opt, idx) => {
              const label      = String.fromCharCode(65 + idx);
              const isSelected = selectedAnswer === opt;
              const correct    = isMatch(opt, currentQuestion.correct_answer, idx);
              const answered   = selectedAnswer !== undefined;

              let rowStyle = 'border-slate-700/50 bg-slate-800/30 hover:bg-slate-700/50 hover:border-sky-500/40';
              if (answered && correct)                     rowStyle = 'border-emerald-500/60 bg-emerald-900/20';
              else if (answered && isSelected && !correct) rowStyle = 'border-red-500/60 bg-red-900/20';

              // Badge inside the option button
              let badgeStyle = 'bg-slate-900 text-slate-400';
              if (answered && correct)                     badgeStyle = 'bg-emerald-500 text-white';
              else if (answered && isSelected && !correct) badgeStyle = 'bg-red-500 text-white';
              else if (isSelected)                         badgeStyle = 'bg-sky-500 text-white';

              return (
                <button
                  key={idx}
                  onClick={() => handleAnswerSelect(opt, idx)}
                  disabled={answered}
                  className={`w-full p-4 rounded-xl border transition-all flex items-center gap-4 text-left ${rowStyle} ${answered ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${badgeStyle}`}>
                    {answered && correct
                      ? <CheckCircle2 className="w-4 h-4" />
                      : answered && isSelected && !correct
                      ? <XCircle className="w-4 h-4" />
                      : label}
                  </div>
                  <span className={`text-slate-200 text-sm leading-relaxed ${isUrdu ? 'font-urdu' : ''}`}>
                    <MD text={opt} />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Explanation */}
          {showExplanation && currentQuestion.explanation && (
            <div className="mt-5 p-4 rounded-xl bg-slate-800/60 border border-slate-600/50 animate-in slide-in-from-bottom-2 duration-300">
              <p className="text-xs font-bold text-sky-400 uppercase tracking-wider mb-2">
                {isUrdu ? 'وضاحت' : 'Explanation'}
              </p>
              <MDBlock
                text={currentQuestion.explanation}
                className="text-sm text-slate-300 leading-relaxed"
              />
            </div>
          )}
        </div>

        {/* Next / Finish button */}
        {selectedAnswer !== undefined && (
          <div className="mt-4 flex justify-end">
            <button
              onClick={handleNext}
              className="px-6 py-2.5 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-bold transition-all flex items-center gap-2 shadow-[0_0_15px_rgba(14,165,233,0.3)]"
            >
              {currentQuestionIndex < questions.length - 1
                ? (isUrdu ? 'اگلا سوال' : 'Next Question')
                : (isUrdu ? 'نتائج دیکھیں' : 'See Results')}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // VIEW: Results
  // ─────────────────────────────────────────────────────────────────────────
  if (currentStep === 'results') {
    const pct   = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
    const ring  = pct >= 70
      ? 'border-emerald-500 shadow-emerald-500/20'
      : pct >= 50
      ? 'border-yellow-500 shadow-yellow-500/20'
      : 'border-red-500 shadow-red-500/20';

    return (
      <div className="flex flex-col h-full items-center justify-center p-4">
        <div className="w-full max-w-2xl glass-card p-8 flex flex-col items-center animate-in slide-in-from-bottom-8 duration-500">
          <div className={`w-28 h-28 rounded-full bg-slate-900 border-[6px] flex items-center justify-center shadow-xl mb-6 ${ring}`}>
            <span className="text-3xl font-bold text-white">{pct}%</span>
          </div>

          <h2 className={`text-2xl font-bold text-white mb-1 ${isUrdu ? 'font-urdu' : ''}`}>
            {isUrdu ? 'کوئز مکمل!' : 'Quiz Complete!'}
          </h2>
          <p className={`text-slate-400 mb-6 text-center ${isUrdu ? 'font-urdu' : ''}`}>
            {isUrdu
              ? `آپ نے ${questions.length} میں سے ${score} سوالات صحیح کیے۔`
              : `You scored ${score} out of ${questions.length} correctly.`}
          </p>

          {/* Per-question review */}
          <div className="w-full max-h-64 overflow-y-auto space-y-2 mb-6">
            {questions.map((q, idx) => {
              const userAns  = selectedAnswers[idx] ?? '';
              const optIdx   = q.options.indexOf(userAns);
              const correct  = isMatch(userAns, q.correct_answer, optIdx);
              return (
                <div
                  key={idx}
                  className={`flex items-start gap-3 p-3 rounded-lg border text-sm ${
                    correct
                      ? 'border-emerald-500/30 bg-emerald-900/10'
                      : 'border-red-500/30 bg-red-900/10'
                  }`}
                >
                  {correct
                    ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    : <XCircle      className="w-4 h-4 text-red-400     shrink-0 mt-0.5" />}
                  <div className="min-w-0">
                    <p className="text-slate-300 truncate"><MD text={q.question} /></p>
                    {!correct && (
                      <p className="text-xs text-emerald-400 mt-0.5">
                        {isUrdu ? 'درست جواب:' : 'Correct:'}{' '}
                        <MD text={q.correct_answer} />
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setCurrentStep('config')}
              className="px-6 py-2.5 rounded-full bg-slate-700 hover:bg-slate-600 text-white font-medium transition-colors"
            >
              {isUrdu ? 'ترتیبات' : 'Back to Config'}
            </button>
            <button
              onClick={() => { setCurrentStep('config'); setTopic(''); }}
              className="px-6 py-2.5 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-medium transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              {isUrdu ? 'نیا کوئز' : 'New Quiz'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
