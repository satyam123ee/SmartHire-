const { processScore } = require('../services/score.service');

const connectionFromEnv = () => {
  const url = new URL(process.env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    maxRetriesPerRequest: null,
  };
};

const start = () => {
  const { Worker } = require('bullmq');

  const worker = new Worker(
    'resume-score',
    async (job) => {
      await processScore(job.data.jobId);
    },
    { connection: connectionFromEnv() }
  );

  worker.on('failed', (job, err) => {
    console.error(`Score job ${job?.id || ''} failed: ${err.message}`);
  });

  console.log('AI worker listening on queue resume-score');
  return worker;
};

if (require.main === module) {
  require('../config/env');
  require('../config/db')().then(() => {
    if (!process.env.REDIS_URL) {
      console.error('REDIS_URL is required to run the worker on its own');
      process.exit(1);
    }
    start();
  });
}

module.exports = { start };
