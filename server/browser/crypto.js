// Browser stand-in for the one thing the server code takes from Node's crypto: random bytes for ids.
module.exports = {
  randomBytes(n) {
    const bytes = crypto.getRandomValues(new Uint8Array(n));
    return { toString: () => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') };
  },
};
