const { processScore } = require('../services/score.service');

let queue;

const redisConnection = () => {
  const url = new URL(process.env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    maxRetriesPerRequest: null,
  };
};

const getQueue = () => {
  if (!queue) {
    const { Queue } = require('bullmq');
    queue = new Queue('resume-score', { connection: redisConnection() });
  }
  return queue;
};

const enqueueScore = async (jobId) => {
  if (!process.env.REDIS_URL) {
    setImmediate(() => {
      processScore(jobId).catch((err) => {
        console.error('Score failed:', err.message);
      });
    });
    return { mode: 'inline' };
  }

  await getQueue().add(
    'score',
    { jobId: String(jobId) },
    {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 200,
      removeOnFail: 100,
    }
  );

  return { mode: 'queue' };
};

module.exports = { enqueueScore };
