import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { generateQuiz } from '../../lib/serverAI';
import { getProfileFromRequest } from '../../lib/firebase/authHelper';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {

  // ── GET — fetch saved quizzes ───────────────────────────────────────────
  if (req.method === 'GET') {
    // Resolve student from token or explicit query param
    const caller = await getProfileFromRequest(req, supabase);
    const studentId =
      (req.query.student_id as string) ||
      caller?.profileId ||
      caller?.uid ||
      null;

    if (!studentId) return res.status(200).json({ quizzes: [] });

    const { data, error } = await supabase
      .from('quizzes')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    if (error) return res.status(200).json({ quizzes: [] });
    return res.status(200).json({ quizzes: data || [] });
  }

  // ── POST — generate or save quiz ────────────────────────────────────────
  if (req.method === 'POST') {
    const caller = await getProfileFromRequest(req, supabase);

    const {
      student_id: bodyStudentId,
      subject, topic, content, score,
      total_questions, generate, questionCount,
      difficulty, questionType, language, context, weakAreas,
    } = req.body;

    if (!subject || !topic) {
      return res.status(400).json({ error: 'subject and topic are required' });
    }

    // Resolve student ID: body → Supabase profile id → Firebase uid
    const studentId =
      bodyStudentId ||
      caller?.profileId ||
      caller?.uid ||
      'anonymous';

    // ── AI Generation Mode ────────────────────────────────────────────────
    if (generate === true) {
      try {
        let studentWeakAreas: string[] = weakAreas || [];
        if (studentId !== 'anonymous' && studentWeakAreas.length === 0 && supabaseUrl) {
          const { data: pd } = await supabase
            .from('progress')
            .select('weak_topics')
            .eq('student_id', studentId)
            .eq('subject', subject)
            .maybeSingle();
          studentWeakAreas = pd?.weak_topics || [];
        }

        const questions = await generateQuiz({
          subject,
          topic,
          questionCount: Math.min(questionCount || 8, 8),
          difficulty:    difficulty   || 'medium',
          questionType:  questionType || 'mcq',
          language:      language     || 'EN',
          context:       context      || undefined,
          studentWeakAreas,
        });

        // Save quiz row (best-effort — return questions even if DB fails)
        let quiz_id: string | null = null;
        if (studentId && supabaseUrl) {
          const { data: saved } = await supabase
            .from('quizzes')
            .insert([{
              student_id:      studentId,
              subject,
              topic,
              content:         JSON.stringify(questions),
              score:           null,
              total_questions: questions.length,
            }])
            .select('id')
            .single();
          quiz_id = saved?.id ? String(saved.id) : null;
        }

        return res.status(200).json({ questions, generated: true, quiz_id });
      } catch (e: any) {
        console.error('[API/quizzes AI]', e.message);
        return res.status(500).json({ error: e.message || 'AI generation failed' });
      }
    }

    // ── Manual save mode (score save after quiz) ──────────────────────────
    if (!content) return res.status(400).json({ error: 'content is required for manual save' });

    const { data, error } = await supabase
      .from('quizzes')
      .insert([{ student_id: studentId, subject, topic, content, score, total_questions }])
      .select()
      .single();

    if (error) {
      return res.status(200).json({
        quiz: { id: String(Date.now()), student_id: studentId, subject, topic, score, total_questions },
        warning: error.message,
      });
    }
    return res.status(201).json({ quiz: data });
  }

  // ── PATCH — update score on existing quiz row ───────────────────────────
  if (req.method === 'PATCH') {
    const { id, score } = req.body;
    if (!id) return res.status(400).json({ error: 'id is required' });

    const { data, error } = await supabase
      .from('quizzes')
      .update({ score })
      .eq('id', id)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ quiz: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
