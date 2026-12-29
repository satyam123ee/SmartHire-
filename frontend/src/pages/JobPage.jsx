import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { ArrowIcon } from '../icons';

const EMPTY = {
  company: '',
  role: '',
  status: 'applied',
  appliedDate: new Date().toISOString().slice(0, 10),
  notes: '',
  jobDescriptionText: '',
  resumeText: '',
};

const toDateInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export default function JobPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [scoring, setScoring] = useState(false);

  useEffect(() => {
    if (isNew) return undefined;
    let active = true;
    api(`/api/jobs/${id}`)
      .then((data) => {
        if (!active) return;
        setJob(data.job);
        setForm({
          company: data.job.company || '',
          role: data.job.role || '',
          status: data.job.status || 'applied',
          appliedDate: toDateInput(data.job.appliedDate),
          notes: data.job.notes || '',
          jobDescriptionText: data.job.jobDescriptionText || '',
          resumeText: data.job.resumeText || '',
        });
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isNew]);

  useEffect(() => {
    if (!job || job.aiStatus !== 'pending') return undefined;
    const timer = setInterval(async () => {
      try {
        const data = await api(`/api/jobs/${job._id}`);
        setJob(data.job);
        if (data.job.aiStatus !== 'pending') setScoring(false);
      } catch {
        // Keep the last good copy if a poll fails.
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [job]);

  const onChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const payload = () => ({
    ...form,
    appliedDate: form.appliedDate || undefined,
  });

  const save = async ({ redirect = true } = {}) => {
    setError('');
    setNotice('');
    if (!form.company.trim() || !form.role.trim()) {
      setError('Company and role are required');
      return null;
    }
    setSaving(true);
    try {
      if (isNew) {
        const data = await api('/api/jobs', { method: 'POST', body: payload() });
        if (redirect) navigate(`/jobs/${data.job._id}`, { replace: true });
        return data.job;
      }
      const data = await api(`/api/jobs/${id}`, { method: 'PATCH', body: payload() });
      setJob(data.job);
      setNotice('Saved');
      return data.job;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const score = async () => {
    setError('');
    setNotice('');
    if (!form.resumeText.trim() || !form.jobDescriptionText.trim()) {
      setError('Paste both the job description and your resume before scoring');
      return;
    }
    const saved = await save({ redirect: false });
    if (!saved) return;
    setScoring(true);
    try {
      const data = await api(`/api/jobs/${saved._id}/analyze`, { method: 'POST' });
      setJob(data.job);
      setNotice('Scoring started');
      if (isNew) navigate(`/jobs/${saved._id}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setScoring(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Delete this application?')) return;
    try {
      await api(`/api/jobs/${id}`, { method: 'DELETE' });
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  };

  const pending = scoring || job?.aiStatus === 'pending';
  const providerLabel = job?.aiProvider === 'gemini'
    ? 'Scored by Gemini'
    : job?.aiProvider === 'keyword'
      ? 'Keyword match'
      : '';

  return (
    <div className="page">
      <Link className="back" to="/">
        <ArrowIcon />
        All applications
      </Link>
      <div className="page-head">
        <div>
          <h1>{isNew ? 'New application' : form.role || 'Application'}</h1>
          {!isNew && form.company && <p className="lede">{form.company}</p>}
        </div>
      </div>

      {loading && <p className="muted">Loading…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-ok" role="status">{notice}</p>}

      {!loading && (
        <div className="split">
          <form
            className="stack card"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <div className="grid-2">
              <label>
                Company
                <input name="company" value={form.company} onChange={onChange} required />
              </label>
              <label>
                Role
                <input name="role" value={form.role} onChange={onChange} required />
              </label>
            </div>
            <div className="grid-2">
              <label>
                Status
                <select name="status" value={form.status} onChange={onChange}>
                  <option value="applied">Applied</option>
                  <option value="interview">Interview</option>
                  <option value="offer">Offer</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              <label>
                Applied date
                <input name="appliedDate" type="date" value={form.appliedDate} onChange={onChange} />
              </label>
            </div>
            <label>
              Notes
              <input name="notes" value={form.notes} onChange={onChange} />
            </label>
            <label>
              Job description
              <textarea
                name="jobDescriptionText"
                rows={8}
                value={form.jobDescriptionText}
                onChange={onChange}
              />
            </label>
            <label>
              Resume
              <textarea name="resumeText" rows={8} value={form.resumeText} onChange={onChange} />
            </label>
            <div className="actions">
              <button className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button className="btn btn-accent" type="button" onClick={score} disabled={saving || pending}>
                {pending ? 'Scoring…' : 'Score resume'}
              </button>
              {!isNew && (
                <button className="btn btn-danger" type="button" onClick={remove}>
                  Delete
                </button>
              )}
            </div>
          </form>

          <aside className="card score-panel" aria-live="polite">
            <h2>Match</h2>
            {pending && <p>Comparing your resume to this role…</p>}
            {!pending && job?.aiStatus === 'failed' && (
              <p className="form-error" role="alert">{job.aiError || 'Scoring failed'}</p>
            )}
            {!pending && (job?.aiScore == null) && (
              <p className="muted">Save a job description and resume, then score the match.</p>
            )}
            {!pending && job?.aiScore != null && (
              <>
                <p className="score-number">
                  <span>{job.aiScore}</span>
                  <small>/ 100</small>
                </p>
                <div className="meter" aria-hidden="true">
                  <span style={{ width: `${job.aiScore}%` }} />
                </div>
                {providerLabel && <p className="pill">{providerLabel}</p>}
                <h3>On your resume</h3>
                <ul className="tags">
                  {(job.aiKeywords || []).length === 0 && <li className="muted">None detected</li>}
                  {(job.aiKeywords || []).map((word) => (
                    <li key={word}>{word}</li>
                  ))}
                </ul>
                <h3>Missing from the posting</h3>
                <ul className="tags tags-missing">
                  {(job.aiMissing || []).length === 0 && <li className="muted">No major gaps</li>}
                  {(job.aiMissing || []).map((word) => (
                    <li key={word}>{word}</li>
                  ))}
                </ul>
                <h3>Edits to try</h3>
                <ol className="tips">
                  {(job.aiTips || []).map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ol>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
