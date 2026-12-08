// Local web server for the schedule app. Start with `npm start`, then open http://localhost:3000
// Data comes from data/schedule.json. (In production, functions.js serves the same API from Firebase.)
const path = require('path');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const app = createApp({ staticDir: path.join(__dirname, '..', 'public') });

// Only reachable from this computer.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Schedule app running at http://localhost:${PORT}`);
});
