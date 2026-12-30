import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { getProfileFromRequest } from '../../lib/firebase/authHelper';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // ── Resolve the Firebase-authed caller ───────────────────────────────────
  const caller = await getProfileFromRequest(req, supabase);

  if (req.method === 'GET') {
    const { assignment_id, student_id } = req.query;

    let query = supabase
      .from('assignment_submissions')
      .select('*, profiles:student_id(full_name)')
      .order('submitted_at', { ascending: false });

    if (assignment_id) query = query.eq('assignment_id', assignment_id as string);
    if (student_id)    query = query.eq('student_id',    student_id    as string);

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ submissions: data || [] });
  }

  if (req.method === 'POST') {
    const { assignment_id, content, file_url, status, score, feedback } = req.body;

    if (!assignment_id) {
      return res.status(400).json({ error: 'assignment_id is required' });
    }

    // Use Supabase profile ID from Firebase token; fall back to uid if no profile row yet
    const studentId = caller?.profileId || caller?.uid || 'anonymous';

    const { data, error } = await supabase
      .from('assignment_submissions')
      .upsert({
        assignment_id,
        student_id:   studentId,
        content:      content  ?? null,
        file_url:     file_url ?? null,
        status:       status   || 'submitted',
        score:        score    ?? null,
        feedback:     feedback ?? null,
        submitted_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('[submissions] upsert error:', error.message);
      // Return 200 with partial data so the client can still mark it done
      return res.status(200).json({
        submission: { assignment_id, student_id: studentId, status: 'submitted' },
        warning:    error.message,
      });
    }

    return res.status(201).json({ submission: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
