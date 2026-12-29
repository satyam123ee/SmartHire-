const Job = require('../models/Job');
const { enqueueScore } = require('../queues/score.queue');

const ownedJobQuery = (userId, jobId) => ({
  _id: jobId,
  userId,
});

exports.getJobs = async (req, res) => {
  try {
    const jobs = await Job.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json({ jobs });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.createJob = async (req, res) => {
  try {
    const {
      company,
      role,
      status,
      jobDescriptionText,
      resumeText,
      appliedDate,
      notes,
    } = req.body;

    if (!company || !role) {
      return res.status(400).json({ message: 'Company and role are required' });
    }

    const job = await Job.create({
      userId: req.user.id,
      company,
      role,
      status,
      jobDescriptionText,
      resumeText,
      appliedDate,
      notes,
    });

    res.status(201).json({ job });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.getJob = async (req, res) => {
  try {
    const job = await Job.findOne(ownedJobQuery(req.user.id, req.params.id));
    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    res.json({ job });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.updateJob = async (req, res) => {
  try {
    const allowedFields = [
      'company',
      'role',
      'status',
      'jobDescriptionText',
      'resumeText',
      'appliedDate',
      'notes',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const job = await Job.findOneAndUpdate(
      ownedJobQuery(req.user.id, req.params.id),
      updates,
      { returnDocument: 'after', runValidators: true }
    );

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    res.json({ job });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.analyzeJob = async (req, res) => {
  try {
    const job = await Job.findOne(ownedJobQuery(req.user.id, req.params.id));
    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    if (!job.resumeText?.trim() || !job.jobDescriptionText?.trim()) {
      return res.status(400).json({
        message: 'Add a resume and a job description before scoring',
      });
    }

    job.aiStatus = 'pending';
    job.aiError = '';
    await job.save();

    try {
      await enqueueScore(job._id);
    } catch (err) {
      job.aiStatus = 'failed';
      job.aiError = err.message;
      await job.save();
      return res.status(503).json({ message: 'Could not queue scoring', job });
    }

    res.json({ job });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.deleteJob = async (req, res) => {
  try {
    const job = await Job.findOneAndDelete(ownedJobQuery(req.user.id, req.params.id));
    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    res.json({ message: 'Job deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};
