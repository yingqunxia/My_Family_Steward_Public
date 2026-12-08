// Wraps a logic call for Express: sends its result as JSON, and validation problems as a 400 with a readable message.
const { ValidationError, ConflictError } = require('./errors');
const { transaction } = require('./storage');

const handle = (fn) => async (req, res) => {
  try {
    const result = await transaction(() => fn(req), req.user && req.user.email);
    res.json(result ?? null);
  } catch (err) {
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
    if (err instanceof ConflictError) return res.status(409).json({ error: 'Someone else saved at the same time. Reload the page and try again.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server. Check the terminal for details.' });
  }
};

module.exports = { handle };
