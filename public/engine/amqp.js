/*
 * AMQP model: exchanges, bindings, queues and consumer delivery.
 * Author: HAMAILI Ahmed-Imad
 */

import { amqpMatch } from './topic-match.js';

// AmqpBroker models the part of AMQP 0-9-1 that the lab leans on: a publisher
// sends to an *exchange* with a routing key, the exchange decides which bound
// *queues* get a copy, and the message then waits in the queue until a consumer
// reads it. That "waits in the queue" bit is the answer to the lab's question
// about where messages live between send and receive.
export class AmqpBroker {
  constructor(log) {
    this.log = log;
    this.exchanges = new Map(); // name -> { type }
    this.queues = new Map();    // name -> { messages: [], consumers: [], rr: 0 }
    this.bindings = [];         // { exchange, queue, key }

    // The conventional default exchanges always exist, so set them up silently
    // rather than narrating them every time the broker starts.
    for (const [name, type] of [['amq.direct', 'direct'], ['amq.topic', 'topic'], ['amq.fanout', 'fanout']]) {
      this.exchanges.set(name, { type });
    }
  }

  declareExchange(name, type) {
    if (!['direct', 'topic', 'fanout'].includes(type)) {
      throw new Error(`unsupported exchange type: ${type}`);
    }
    if (!this.exchanges.has(name)) {
      this.exchanges.set(name, { type });
      this.log({ protocol: 'amqp', type: 'exchange-declared', exchange: name, exchangeType: type });
    }
    return name;
  }

  declareQueue(name) {
    if (!this.queues.has(name)) {
      this.queues.set(name, { messages: [], consumers: [], rr: 0 });
      this.log({ protocol: 'amqp', type: 'queue-declared', queue: name });
    }
    return name;
  }

  bindQueue(exchange, queue, key = '') {
    this.declareExchange(exchange, this.exchanges.get(exchange)?.type || 'direct');
    this.declareQueue(queue);
    this.bindings.push({ exchange, queue, key });
    this.log({ protocol: 'amqp', type: 'bind', exchange, queue, key });
  }

  publish(exchange, routingKey, payload) {
    const ex = this.exchanges.get(exchange);
    if (!ex) {
      this.log({ protocol: 'amqp', type: 'error', reason: `no exchange ${exchange}` });
      return [];
    }
    this.log({ protocol: 'amqp', type: 'publish', exchange, exchangeType: ex.type, routingKey, payload });

    const targets = new Set();
    for (const bnd of this.bindings) {
      if (bnd.exchange !== exchange) continue;
      if (this.routes(ex.type, bnd.key, routingKey)) {
        targets.add(bnd.queue);
      }
    }

    if (targets.size === 0) {
      this.log({ protocol: 'amqp', type: 'unroutable', exchange, routingKey });
      return [];
    }

    for (const queue of targets) {
      const q = this.queues.get(queue);
      q.messages.push({ routingKey, payload });
      this.log({ protocol: 'amqp', type: 'enqueue', queue, routingKey, payload, depth: q.messages.length });
      this.drain(queue);
    }
    return [...targets];
  }

  routes(exchangeType, bindingKey, routingKey) {
    if (exchangeType === 'fanout') return true;
    if (exchangeType === 'direct') return bindingKey === routingKey;
    return amqpMatch(bindingKey, routingKey); // topic
  }

  consume(queue, consumerId) {
    this.declareQueue(queue);
    const q = this.queues.get(queue);
    q.consumers.push(consumerId);
    this.log({ protocol: 'amqp', type: 'consume', queue, consumerId });
    this.drain(queue);
  }

  // Hand queued messages to consumers, round-robin, one each, until either runs
  // out. With no consumer the messages simply stay put.
  drain(queue) {
    const q = this.queues.get(queue);
    while (q.messages.length > 0 && q.consumers.length > 0) {
      const msg = q.messages.shift();
      const consumerId = q.consumers[q.rr % q.consumers.length];
      q.rr++;
      this.log({ protocol: 'amqp', type: 'deliver', queue, consumerId, ...msg });
    }
  }

  snapshot() {
    return {
      exchanges: [...this.exchanges.entries()].map(([name, e]) => ({ name, ...e })),
      queues: [...this.queues.entries()].map(([name, q]) => ({
        name,
        depth: q.messages.length,
        consumers: q.consumers.length,
      })),
      bindings: this.bindings.slice(),
    };
  }
}
