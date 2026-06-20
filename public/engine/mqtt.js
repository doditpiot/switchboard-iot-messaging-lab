/*
 * MQTT broker model: subscriptions, topic matching, retained messages and QoS events.
 * Author: HAMAILI Ahmed-Imad
 */

import { mqttMatch } from './topic-match.js';

// MqttBroker is an in-memory MQTT-ish broker. It does not speak the wire
// protocol; it models the behaviour we actually care about for the playground:
// topic matching, the three QoS handshakes, and retained messages.
//
// Every interesting thing it does is reported through the `log` callback so the
// UI can draw it.
export class MqttBroker {
  constructor(log) {
    this.log = log;
    this.subs = new Map();      // subId -> { clientId, filter }
    this.retained = new Map();  // topic  -> payload
    this.nextSub = 1;
  }

  subscribe(clientId, filter) {
    const subId = `mqtt-sub-${this.nextSub++}`;
    this.subs.set(subId, { clientId, filter });
    this.log({ protocol: 'mqtt', type: 'subscribe', clientId, filter, subId });

    // A fresh subscriber immediately gets any retained message that matches.
    for (const [topic, payload] of this.retained) {
      if (mqttMatch(filter, topic)) {
        this.log({ protocol: 'mqtt', type: 'deliver', clientId, topic, payload, qos: 0, retained: true });
      }
    }
    return subId;
  }

  unsubscribe(subId) {
    const sub = this.subs.get(subId);
    if (!sub) return;
    this.subs.delete(subId);
    this.log({ protocol: 'mqtt', type: 'unsubscribe', clientId: sub.clientId, filter: sub.filter, subId });
  }

  publish(clientId, topic, payload, qos = 0, retain = false) {
    this.log({ protocol: 'mqtt', type: 'publish', clientId, topic, payload, qos, retain });

    if (retain) {
      // An empty retained payload clears the retained message for that topic.
      if (payload === '') {
        this.retained.delete(topic);
        this.log({ protocol: 'mqtt', type: 'retain-clear', topic });
      } else {
        this.retained.set(topic, payload);
        this.log({ protocol: 'mqtt', type: 'retain', topic, payload });
      }
    }

    this.runQosHandshake(clientId, qos);

    const matched = [...this.subs.values()].filter((s) => mqttMatch(s.filter, topic));
    if (matched.length === 0) {
      this.log({ protocol: 'mqtt', type: 'no-subscriber', topic });
      return matched.length;
    }
    for (const s of matched) {
      this.log({ protocol: 'mqtt', type: 'deliver', clientId: s.clientId, topic, payload, qos, retained: false });
    }
    return matched.length;
  }

  // Each QoS level has a different delivery guarantee and a different exchange
  // of control packets. We emit those packets so they show up on the wire view.
  runQosHandshake(clientId, qos) {
    if (qos === 0) {
      return; // at most once: fire and forget, no acknowledgement
    }
    if (qos === 1) {
      // at least once
      this.log({ protocol: 'mqtt', type: 'qos', clientId, qos, packet: 'PUBLISH' });
      this.log({ protocol: 'mqtt', type: 'qos', clientId, qos, packet: 'PUBACK' });
      return;
    }
    if (qos === 2) {
      // exactly once: the four-way handshake
      this.log({ protocol: 'mqtt', type: 'qos', clientId, qos, packet: 'PUBLISH' });
      this.log({ protocol: 'mqtt', type: 'qos', clientId, qos, packet: 'PUBREC' });
      this.log({ protocol: 'mqtt', type: 'qos', clientId, qos, packet: 'PUBREL' });
      this.log({ protocol: 'mqtt', type: 'qos', clientId, qos, packet: 'PUBCOMP' });
    }
  }

  snapshot() {
    return {
      subscriptions: [...this.subs.entries()].map(([subId, s]) => ({ subId, ...s })),
      retained: [...this.retained.entries()].map(([topic, payload]) => ({ topic, payload })),
    };
  }
}
