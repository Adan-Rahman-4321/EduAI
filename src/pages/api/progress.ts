import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { getProfileFromRequest } from '../../lib/firebase/authHelper';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Resolve the Firebase-authed caller
  const caller = await getProfileFromRequest(req, supabase);

  // ── GET ──────────────────────────────────────────────────────────────────
  if (req.method === 'GET') {
    const studentId =
      (req.query.student_id as string) ||
      caller?.profileId ||
      caller?.uid ||
      null;

    if (!studentId) return res.status(200).json({ progress: [] });

    const { data, error } = await supabase
      .from('progress')
      .select('*')
      .eq('student_id', studentId);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ progress: data || [] });
  }

  // ── POST — upsert mastery after a quiz attempt ───────────────────────────
  // Body: { subject, topic, mastery_percentage, score, total_questions }
  if (req.method === 'POST' || req.method === 'PUT') {
    const {
      subject,
      topic,
      mastery_percentage,
      weak_topics,
      score,
      total_questions,
    } = req.body;

    if (!subject) return res.status(400).json({ error: 'subject is required' });

    const studentId =
      (req.body.student_id as string) ||
      caller?.profileId ||
      caller?.uid ||
      null;

    if (!studentId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Derive mastery from score if not explicitly provided
    const pct =
      mastery_percentage != null
        ? mastery_percentage
        : total_questions > 0
        ? Math.round((score / total_questions) * 100)
        : null;

    const payload: Record<string, unknown> = {
      student_id:  studentId,
      subject,
      updated_at:  new Date().toISOString(),
    };
    if (topic                != null) payload.topic               = topic;
    if (pct                  != null) payload.mastery_percentage  = pct;
    if (weak_topics          != null) payload.weak_topics         = weak_topics;

    const { data, error } = await supabase
      .from('progress')
      .upsert(payload, { onConflict: 'student_id,subject' })
      .select()
      .single();

    if (error) {
      console.error('[progress] upsert error:', error.message);
      return res.status(200).json({
        progress: payload,
        warning:  error.message,
      });
    }
    return res.status(200).json({ progress: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
