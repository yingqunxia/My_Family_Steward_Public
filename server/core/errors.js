// Thrown for problems the user can fix (bad input); the API turns it into a 400 with a readable message.
class ValidationError extends Error {}

// Thrown by a storage backend when the data changed since it was read; storage.js retries the request.
class ConflictError extends Error {}

module.exports = { ValidationError, ConflictError };
