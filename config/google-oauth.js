// Optional OAuth defaults for local use via environment variables.
module.exports = {
  clientId: process.env.GOOGLE_CLIENT_ID || '',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || ''
};
