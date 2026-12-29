require('dotenv').config();

const required = ['MONGO_URI', 'JWT_SECRET', 'AI_SERVICE_SECRET'];

const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

module.exports = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  aiServiceSecret: process.env.AI_SERVICE_SECRET,
};
