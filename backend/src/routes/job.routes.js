const express = require('express');
const jobController = require('../controllers/job.controller');
const authMiddleware = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', jobController.getJobs);
router.post('/', jobController.createJob);
router.post('/:id/analyze', jobController.analyzeJob);
router.get('/:id', jobController.getJob);
router.patch('/:id', jobController.updateJob);
router.delete('/:id', jobController.deleteJob);

module.exports = router;
