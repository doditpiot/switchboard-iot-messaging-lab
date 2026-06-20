/*
 * Address mapping helpers used to demonstrate protocol bridging.
 * Author: HAMAILI Ahmed-Imad
 */

// One physical sensor, several protocols. Each protocol names things its own
// way, so to bridge between them we pick a canonical form and translate to and
// from it. This mirrors the lab exercise where a message sent over STOMP comes
// out of an MQTT subscriber on the same broker.
//
// canonical:  home.kitchen.temperature   (dot separated)
// mqtt topic: home/kitchen/temperature
// stomp dest: /topic/home.kitchen.temperature

export function mqttToCanonical(topic) {
  return topic.split('/').join('.');
}

export function canonicalToMqtt(addr) {
  return addr.split('.').join('/');
}

export function stompToCanonical(destination) {
  return destination.replace(/^\/(topic|queue)\//, '');
}

export function canonicalToStomp(addr) {
  return `/topic/${addr}`;
}

// Bridge helpers. Given the subscribers on one protocol and a message on the
// other, return who should receive it. Kept as pure functions so the bridge is
// easy to test on its own.
import { mqttMatch } from './topic-match.js';

export function bridgeMqttToStomp(stompSubs, topic, payload) {
  const dest = canonicalToStomp(mqttToCanonical(topic));
  return stompSubs
    .filter((s) => s.destination === dest)
    .map((s) => ({ clientId: s.clientId, destination: dest, body: payload }));
}

export function bridgeStompToMqtt(mqttSubs, destination, body) {
  const topic = canonicalToMqtt(stompToCanonical(destination));
  return mqttSubs
    .filter((s) => mqttMatch(s.filter, topic))
    .map((s) => ({ clientId: s.clientId, topic, payload: body }));
}
