import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, clearSession } from '../api';
import { PlusIcon } from '../icons';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
];

const formatDate = (value) => {
  if (!value) return 'No date';
  return new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function BoardPage() {
  const [jobs, setJobs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api('/api/jobs')
      .then((data) => {
        if (active) setJobs(data.jobs || []);
      })
      .catch((err) => {
        if (err.status === 401) {
          clearSession();
          window.location.assign('/login');
          return;
        }
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = FILTERS.slice(1).map((item) => ({
    ...item,
    count: jobs.filter((job) => job.status === item.id).length,
  }));
  const visible = filter === 'all' ? jobs : jobs.filter((job) => job.status === filter);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Applications</h1>
          <p className="lede">Track where you applied and how well your resume matches.</p>
        </div>
        <Link className="btn btn-primary" to="/jobs/new">
          <PlusIcon />
          New application
        </Link>
      </div>

      <section className="stats" aria-label="Application counts">
        {counts.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`stat ${filter === item.id ? 'is-active' : ''}`}
            onClick={() => setFilter(filter === item.id ? 'all' : item.id)}
          >
            <span className="stat-count">{item.count}</span>
            <span className="stat-label">{item.label}</span>
          </button>
        ))}
      </section>

      <div className="filters" role="tablist" aria-label="Filter by status">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`chip ${filter === item.id ? 'is-active' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && <p className="muted">Loading applications…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {!loading && visible.length === 0 && (
        <div className="empty">
          <h2>{jobs.length === 0 ? 'No applications yet' : 'Nothing in this stage'}</h2>
          <p>Add a company and role, paste the posting and your resume, then score the match.</p>
          <Link className="btn btn-primary" to="/jobs/new">Add your first application</Link>
        </div>
      )}

      <ul className="job-list">
        {visible.map((job) => (
          <li key={job._id}>
            <Link className="job-card" to={`/jobs/${job._id}`}>
              <div>
                <h2>{job.role}</h2>
                <p>{job.company}</p>
              </div>
              <div className="job-card-meta">
                <span className={`pill pill-${job.status}`}>{job.status}</span>
                <span className="score-label">
                  {job.aiScore == null ? 'Not scored' : `${job.aiScore} match`}
                </span>
                <span className="muted">{formatDate(job.appliedDate)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
