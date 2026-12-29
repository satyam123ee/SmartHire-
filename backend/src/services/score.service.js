const Job = require('../models/Job');

const aiBase = () => (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

const callAi = async (resumeText, jobDescriptionText) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  try {
    const res = await fetch(`${aiBase()}/score`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AI-Service-Secret': process.env.AI_SERVICE_SECRET || '',
      },
      body: JSON.stringify({ resumeText, jobDescriptionText }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = data.detail || data.message || 'AI service error';
      throw new Error(typeof detail === 'string' ? detail : 'AI service error');
    }

    if (typeof data.score !== 'number' || Number.isNaN(data.score)) {
      throw new Error('AI service returned an invalid score');
    }

    const asList = (value) =>
      Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean).slice(0, 20) : [];

    return {
      score: Math.max(0, Math.min(100, Math.round(data.score))),
      keywords: asList(data.keywords),
      missingKeywords: asList(data.missingKeywords),
      tips: asList(data.tips).slice(0, 8),
      provider: typeof data.provider === 'string' ? data.provider : '',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('AI service timed out');
    }
    const refused = err.cause?.code === 'ECONNREFUSED' || /fetch failed/i.test(err.message);
    if (refused) {
      throw new Error('AI service is not running on port 8000');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const processScore = async (jobId) => {
  const job = await Job.findById(jobId);
  if (!job) return;

  if (!job.resumeText?.trim() || !job.jobDescriptionText?.trim()) {
    job.aiStatus = 'failed';
    job.aiError = 'Resume and job description are required';
    await job.save();
    return;
  }

  try {
    const result = await callAi(job.resumeText, job.jobDescriptionText);
    job.aiScore = result.score;
    job.aiKeywords = result.keywords;
    job.aiMissing = result.missingKeywords;
    job.aiTips = result.tips;
    job.aiProvider = result.provider;
    job.aiStatus = 'completed';
    job.aiError = '';
    await job.save();
  } catch (err) {
    job.aiStatus = 'failed';
    job.aiError = err.message || 'Scoring failed';
    await job.save();
    throw err;
  }
};

module.exports = { processScore };
