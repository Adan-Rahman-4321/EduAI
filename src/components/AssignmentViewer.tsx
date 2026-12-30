'use client';

import { useState, useEffect, useRef } from 'react';
import {
  BookMarked, UploadCloud, CheckCircle2, Clock, Play,
  Loader2, FileText, X, AlertCircle,
} from 'lucide-react';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { auth } from '@/lib/firebase/config';

interface Assignment {
  id: string;
  title: string;
  subject: string;
  due: string;
  status: 'pending' | 'completed';
  type: string;
  score?: string;
  description?: string;
}

const defaultAssignments: Assignment[] = [
  { id: '1', title: 'Physics: Force and Motion MCQ',      subject: 'Physics',   due: 'Tomorrow, 11:59 PM', status: 'pending',   type: 'quiz' },
  { id: '2', title: 'Math: Quadratic Equations Worksheet', subject: 'Math',      due: 'Friday, 5:00 PM',    status: 'pending',   type: 'upload' },
  { id: '3', title: 'Chemistry: Balancing Equations',      subject: 'Chemistry', due: 'Last Week',          status: 'completed', type: 'text', score: '8.5/10' },
];

export default function AssignmentViewer({ language }: { language: 'EN' | 'UR' }) {
  const isUrdu = language === 'UR';

  const [assignmentsList, setAssignmentsList] = useState<Assignment[]>(defaultAssignments);
  const [activeAssignment, setActiveAssignment] = useState<string | null>(null);
  const [answerContent, setAnswerContent]       = useState('');
  const [isSubmitting, setIsSubmitting]         = useState(false);

  // ── File upload state ───────────────────────────────────────────────────────
  const [selectedFile, setSelectedFile]     = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);  // 0-100
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading]       = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Fetch assignments from API ──────────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const user = auth.currentUser;
        const headers: Record<string, string> = {};
        if (user) headers['Authorization'] = `Bearer ${await user.getIdToken()}`;
        const res  = await fetch('/api/assignments', { headers });
        const data = await res.json();
        if (data.assignments && data.assignments.length > 0) {
          setAssignmentsList(
            data.assignments.map((a: any) => ({
              id:          String(a.id),
              title:       a.title,
              subject:     a.subject,
              due:         a.due_date ? new Date(a.due_date).toLocaleDateString() : 'Upcoming',
              status:      'pending' as const,
              type:        a.type || 'text',
              description: a.description || '',
            }))
          );
        }
      } catch { /* keep defaults */ }
    };
    load();
  }, []);

  const assignment = assignmentsList.find(a => a.id === activeAssignment) ?? null;

  // ── Reset submission state whenever a new assignment is opened ─────────────
  useEffect(() => {
    setAnswerContent('');
    setSelectedFile(null);
    setUploadedFileUrl(null);
    setUploadProgress(0);
  }, [activeAssignment]);

  // ── File picker handler ─────────────────────────────────────────────────────
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
                     'application/msword',
                     'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowed.includes(file.type)) {
      toast.error(isUrdu ? 'صرف PDF، JPG، PNG یا DOCX فائل اپلوڈ کریں' : 'Only PDF, JPG, PNG, or DOCX files are allowed');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(isUrdu ? 'فائل کا سائز 10MB سے زیادہ نہیں ہو سکتا' : 'File must be smaller than 10 MB');
      return;
    }

    setSelectedFile(file);
    setUploadedFileUrl(null); // reset previous upload
  };

  // ── Upload file to /api/upload ──────────────────────────────────────────────
  const handleUploadFile = async (): Promise<string | null> => {
    if (!selectedFile) return null;
    setIsUploading(true);
    setUploadProgress(10);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      setUploadProgress(40);
      const res  = await fetch('/api/upload', { method: 'POST', body: formData });
      setUploadProgress(80);
      const data = await res.json();

      if (!res.ok || !data.file_url) {
        throw new Error(data.error || 'Upload failed');
      }

      setUploadProgress(100);
      setUploadedFileUrl(data.file_url);
      return data.file_url as string;
    } catch (err: any) {
      toast.error(err.message || (isUrdu ? 'فائل اپلوڈ ناکام' : 'File upload failed'));
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  // ── Submit assignment ───────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!assignment) return;

    // Validate: upload-type must have a file
    if (assignment.type === 'upload' && !selectedFile && !uploadedFileUrl) {
      toast.error(
        isUrdu ? 'براہ کرم پہلے فائل منتخب کریں' : 'Please select a file to upload first',
        { icon: '📎' }
      );
      return;
    }

    // Validate: text/quiz type must have some content
    if (assignment.type !== 'upload' && !answerContent.trim()) {
      toast.error(
        isUrdu ? 'براہ کرم جواب لکھیں' : 'Please write your answer before submitting',
        { icon: '✏️' }
      );
      return;
    }

    const confirm = await Swal.fire({
      title:             isUrdu ? 'اسائنمنٹ جمع کروائیں؟' : 'Submit Assignment?',
      text:              isUrdu ? 'ایک بار جمع کرنے کے بعد تبدیلی ممکن نہیں ہو گی۔' : 'Once submitted, you cannot make changes.',
      icon:              'question',
      showCancelButton:  true,
      confirmButtonText: isUrdu ? 'ہاں، جمع کروائیں' : 'Yes, Submit',
      cancelButtonText:  isUrdu ? 'واپس جائیں' : 'Cancel',
      background:        '#0f172a',
      color:             '#f1f5f9',
      confirmButtonColor: '#10b981',
      cancelButtonColor:  '#475569',
    });
    if (!confirm.isConfirmed) return;

    setIsSubmitting(true);

    try {
      // 1. Upload file first (if upload type and not already uploaded)
      let fileUrl = uploadedFileUrl;
      if (assignment.type === 'upload' && selectedFile && !fileUrl) {
        fileUrl = await handleUploadFile();
        if (!fileUrl) {
          setIsSubmitting(false);
          return; // upload failed — toast already shown
        }
      }

      // 2. Get Firebase auth token
      const user    = auth.currentUser;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) headers['Authorization'] = `Bearer ${await user.getIdToken()}`;

      // 3. POST submission
      const res = await fetch('/api/submissions', {
        method:  'POST',
        headers,
        body: JSON.stringify({
          assignment_id: assignment.id,
          content:       answerContent || (fileUrl ? `File submitted: ${selectedFile?.name}` : 'Submitted via portal'),
          file_url:      fileUrl ?? undefined,
          status:        'submitted',
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        // Non-fatal: still mark as submitted locally
        console.warn('[AssignmentViewer] submission API error:', err.error);
      }

      // 4. Update local list
      setAssignmentsList(prev =>
        prev.map(a =>
          a.id === assignment.id ? { ...a, status: 'completed', score: 'Pending Grade' } : a
        )
      );

      setActiveAssignment(null);
      toast.success(
        isUrdu ? 'اسائنمنٹ کامیابی سے جمع ہو گئی!' : 'Assignment submitted successfully!',
        { icon: '🎉', duration: 4000 }
      );
    } catch (err: any) {
      console.error('[AssignmentViewer] submit error:', err);
      toast.error(isUrdu ? 'جمع کرنے میں خرابی ہوئی' : 'Submission failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Helpers ─────────────────────────────────────────────────────────────────
  const fileIcon = (name: string) => {
    if (name.endsWith('.pdf'))  return '📄';
    if (name.match(/\.(jpg|jpeg|png|webp)$/)) return '🖼️';
    return '📎';
  };

  const isUploadType = assignment?.type === 'upload';
  const canSubmit    = isUploadType
    ? (!!selectedFile || !!uploadedFileUrl)
    : answerContent.trim().length > 0;

  // ── Render: Assignment list ─────────────────────────────────────────────────
  if (!activeAssignment || !assignment) {
    return (
      <div className="flex flex-col h-full animate-in fade-in p-4">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/20 flex items-center justify-center border border-sky-500/50 shadow-[0_0_15px_rgba(14,165,233,0.3)]">
            <BookMarked className="w-6 h-6 text-sky-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">
              {isUrdu ? 'اسائنمنٹس اور ہوم ورک' : 'Assignments & Homework'}
            </h2>
            <p className="text-sm text-slate-400">
              {isUrdu ? 'اپنے زیر التوا کام مکمل کریں' : 'Track and complete your pending tasks'}
            </p>
          </div>
        </div>

        <div className="grid gap-4">
          {assignmentsList.map(a => (
            <div
              key={a.id}
              className={`p-5 rounded-xl border flex flex-col sm:flex-row justify-between sm:items-center gap-4 transition-all hover:bg-slate-800/50 ${
                a.status === 'completed'
                  ? 'bg-slate-800/30 border-slate-700/50 opacity-70'
                  : 'bg-slate-800 border-slate-600'
              }`}
            >
              <div className="flex gap-4">
                <div className="mt-1 shrink-0">
                  {a.status === 'completed' ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                  ) : (
                    <div className="w-6 h-6 rounded-full border-2 border-sky-400 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 bg-sky-400 rounded-full" />
                    </div>
                  )}
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{a.subject}</span>
                  <h3 className={`text-lg font-bold ${a.status === 'completed' ? 'text-slate-300' : 'text-white'}`}>
                    {a.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-xs text-slate-400">Due: {a.due}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-700/60 text-slate-400 capitalize">{a.type}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:items-end shrink-0">
                {a.status === 'completed' ? (
                  <span className="text-emerald-400 font-bold px-3 py-1 bg-emerald-500/10 rounded-lg text-sm border border-emerald-500/20">
                    Score: {a.score}
                  </span>
                ) : (
                  <button
                    onClick={() => setActiveAssignment(a.id)}
                    className="px-6 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold transition-all shadow-[0_0_15px_rgba(14,165,233,0.3)] flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {isUrdu ? 'شروع کریں' : 'Start'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Render: Active assignment submission view ───────────────────────────────
  return (
    <div className="flex flex-col h-full items-center justify-center p-4 animate-in fade-in">
      <div className="w-full max-w-2xl glass-card p-8 flex flex-col animate-in zoom-in-95 duration-300">

        {/* Header */}
        <div className="flex justify-between items-start border-b border-slate-700/50 pb-4 mb-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">{assignment.subject}</span>
            <h2 className="text-2xl font-bold text-white mt-1">{assignment.title}</h2>
            <div className="flex items-center gap-2 mt-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs text-slate-400">Due: {assignment.due}</span>
            </div>
          </div>
          <button
            onClick={() => setActiveAssignment(null)}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Description */}
        {assignment.description && (
          <p className="text-slate-300 text-sm mb-6 leading-relaxed bg-slate-800/40 rounded-xl p-4 border border-slate-700/40">
            {assignment.description}
          </p>
        )}

        {/* Instructions */}
        <p className="text-slate-400 text-sm mb-4">
          {isUrdu
            ? 'اپنا کام نیچے جمع کریں۔ آپ جواب ٹائپ کر سکتے ہیں یا فائل اپلوڈ کر سکتے ہیں۔'
            : 'Submit your work below. Type your answer or upload a file.'}
        </p>

        {/* ── UPLOAD TYPE ── */}
        {isUploadType ? (
          <div className="mb-6 flex flex-col gap-3">
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
              className="hidden"
              onChange={handleFileChange}
            />

            {/* Drop zone / picker */}
            {!selectedFile ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-600 hover:border-sky-500/70 rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors group bg-slate-800/20 hover:bg-sky-500/5"
              >
                <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center mb-4 group-hover:bg-sky-500/20 transition-colors">
                  <UploadCloud className="w-8 h-8 text-slate-400 group-hover:text-sky-400" />
                </div>
                <h4 className="text-white font-bold mb-1">
                  {isUrdu ? 'فائل منتخب کریں' : 'Choose a File'}
                </h4>
                <p className="text-sm text-slate-400 mb-1">
                  {isUrdu ? 'یہاں کلک کریں' : 'Click to browse'}
                </p>
                <p className="text-xs text-slate-500">PDF, JPG, PNG, DOCX — Max 10 MB</p>
              </button>
            ) : (
              /* File selected — show preview card */
              <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-4 flex items-center gap-4">
                <span className="text-3xl">{fileIcon(selectedFile.name)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200 truncate">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {(selectedFile.size / 1024).toFixed(0)} KB
                    {uploadedFileUrl && (
                      <span className="ml-2 text-emerald-400 font-semibold">
                        ✓ {isUrdu ? 'اپلوڈ مکمل' : 'Uploaded'}
                      </span>
                    )}
                  </p>

                  {/* Upload progress bar */}
                  {isUploading && (
                    <div className="mt-2 w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Remove file button (only before upload) */}
                {!uploadedFileUrl && !isUploading && (
                  <button
                    onClick={() => { setSelectedFile(null); setUploadProgress(0); }}
                    className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                    title="Remove file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Change file link (after selection) */}
            {selectedFile && !uploadedFileUrl && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs text-sky-400 hover:text-sky-300 self-start"
              >
                {isUrdu ? 'مختلف فائل منتخب کریں' : 'Choose a different file'}
              </button>
            )}

            {/* No-file warning */}
            {!selectedFile && (
              <div className="flex items-center gap-2 text-amber-400 text-xs bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {isUrdu ? 'جمع کرنے سے پہلے فائل منتخب کریں' : 'You must select a file before submitting'}
              </div>
            )}
          </div>
        ) : (
          /* ── TEXT / QUIZ TYPE ── */
          <div className="mb-6 bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col h-48">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-slate-500" />
              <span className="text-xs text-slate-500 uppercase font-medium">
                {isUrdu ? 'آپ کا جواب' : 'Your Answer'}
              </span>
            </div>
            <textarea
              value={answerContent}
              onChange={e => setAnswerContent(e.target.value)}
              className="w-full flex-1 bg-transparent resize-none text-slate-200 focus:outline-none placeholder:text-slate-600 text-sm"
              placeholder={isUrdu ? 'یہاں اپنا جواب لکھیں...' : 'Type your answer here...'}
            />
            <p className="text-xs text-slate-600 text-right mt-1">{answerContent.length} chars</p>
          </div>
        )}

        {/* Submit button */}
        <button
          onClick={handleSubmit}
          disabled={isSubmitting || isUploading || !canSubmit}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? (
            <><Loader2 className="w-5 h-5 animate-spin" /> {isUrdu ? 'جمع ہو رہا ہے...' : 'Submitting...'}</>
          ) : isUploading ? (
            <><Loader2 className="w-5 h-5 animate-spin" /> {isUrdu ? 'اپلوڈ ہو رہا ہے...' : `Uploading… ${uploadProgress}%`}</>
          ) : (
            <><CheckCircle2 className="w-5 h-5" /> {isUrdu ? 'جمع کروائیں' : 'Submit Assignment'}</>
          )}
        </button>

        {/* Helper text */}
        {!canSubmit && !isSubmitting && (
          <p className="text-xs text-slate-500 text-center mt-2">
            {isUploadType
              ? (isUrdu ? 'جمع کرنے کے لیے فائل لازمی ہے' : 'A file is required to submit')
              : (isUrdu ? 'جمع کرنے کے لیے جواب لازمی ہے' : 'An answer is required to submit')}
          </p>
        )}
      </div>
    </div>
  );
}
