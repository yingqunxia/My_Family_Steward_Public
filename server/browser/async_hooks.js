// Browser stand-in for Node's AsyncLocalStorage. The request logic is synchronous, so a plain variable works.
class AsyncLocalStorage {
  run(store, fn) {
    const previous = this.current;
    this.current = store;
    try { return fn(); } finally { this.current = previous; }
  }

  getStore() { return this.current; }
}

module.exports = { AsyncLocalStorage };
