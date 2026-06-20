/*
 * STOMP model: destinations, subscriptions and transaction buffering.
 * Author: HAMAILI Ahmed-Imad
 */

// StompBroker models STOMP destinations and the frame exchange the lab walks
// through: SUBSCRIBE / SEND / UNSUBSCRIBE, plus transactions driven by
// BEGIN / COMMIT / ABORT.
//
// STOMP destinations are opaque strings as far as the protocol is concerned, so
// matching here is a plain equality check (no wildcards).
export class StompBroker {
  constructor(log) {
    this.log = log;
    this.subs = new Map(); // subId -> { clientId, destination }
    this.txs = new Map();  // txId  -> [ { destination, body } ]
  }

  subscribe(clientId, destination, subId) {
    this.subs.set(subId, { clientId, destination });
    this.log({ protocol: 'stomp', type: 'subscribe', clientId, destination, subId });
  }

  unsubscribe(subId) {
    const sub = this.subs.get(subId);
    if (!sub) return;
    this.subs.delete(subId);
    this.log({ protocol: 'stomp', type: 'unsubscribe', clientId: sub.clientId, destination: sub.destination, subId });
  }

  // A SEND either goes out immediately, or, if it names a transaction, is held
  // until that transaction commits.
  send(clientId, destination, body, txId = null) {
    if (txId) {
      const pending = this.txs.get(txId);
      if (!pending) {
        this.log({ protocol: 'stomp', type: 'error', reason: `unknown transaction ${txId}` });
        return;
      }
      pending.push({ destination, body });
      this.log({ protocol: 'stomp', type: 'tx-enqueue', txId, destination, body });
      return;
    }
    this.deliver(destination, body, clientId);
  }

  begin(txId) {
    this.txs.set(txId, []);
    this.log({ protocol: 'stomp', type: 'tx-begin', txId });
  }

  // COMMIT flushes everything that was buffered under the transaction, in order,
  // as one atomic batch.
  commit(txId) {
    const pending = this.txs.get(txId) || [];
    this.log({ protocol: 'stomp', type: 'tx-commit', txId, count: pending.length });
    for (const m of pending) {
      this.deliver(m.destination, m.body, `tx:${txId}`);
    }
    this.txs.delete(txId);
  }

  // ABORT throws the buffered messages away. Nothing is delivered.
  abort(txId) {
    const dropped = (this.txs.get(txId) || []).length;
    this.txs.delete(txId);
    this.log({ protocol: 'stomp', type: 'tx-abort', txId, dropped });
  }

  deliver(destination, body, from) {
    const matched = [...this.subs.values()].filter((s) => s.destination === destination);
    if (matched.length === 0) {
      this.log({ protocol: 'stomp', type: 'no-subscriber', destination, from });
      return 0;
    }
    for (const s of matched) {
      this.log({ protocol: 'stomp', type: 'message', clientId: s.clientId, destination, body, from });
    }
    return matched.length;
  }

  snapshot() {
    return {
      subscriptions: [...this.subs.entries()].map(([subId, s]) => ({ subId, ...s })),
      openTransactions: [...this.txs.entries()].map(([txId, p]) => ({ txId, buffered: p.length })),
    };
  }
}
