import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mqttMatch, amqpMatch } from '../public/engine/topic-match.js';

test('mqtt: exact and single-level wildcard', () => {
  assert.ok(mqttMatch('home/kitchen/temperature', 'home/kitchen/temperature'));
  assert.ok(mqttMatch('home/+/temperature', 'home/kitchen/temperature'));
  assert.ok(mqttMatch('home/+/temperature', 'home/hall/temperature'));
  assert.ok(!mqttMatch('home/+/temperature', 'home/kitchen/light'));
  assert.ok(!mqttMatch('home/+', 'home/kitchen/temperature')); // '+' is one level only
});

test('mqtt: multi-level wildcard', () => {
  assert.ok(mqttMatch('home/#', 'home/kitchen/temperature'));
  assert.ok(mqttMatch('home/#', 'home')); // '#' also covers the parent level
  assert.ok(mqttMatch('#', 'a/b/c'));
  assert.ok(!mqttMatch('home/#', 'office/kitchen'));
});

test('mqtt: $-topics are not caught by leading wildcards', () => {
  assert.ok(!mqttMatch('#', '$SYS/broker/uptime'));
  assert.ok(!mqttMatch('+/broker/uptime', '$SYS/broker/uptime'));
  assert.ok(mqttMatch('$SYS/#', '$SYS/broker/uptime'));
});

test('amqp: star matches exactly one word', () => {
  assert.ok(amqpMatch('home.*.temperature', 'home.kitchen.temperature'));
  assert.ok(!amqpMatch('home.*.temperature', 'home.kitchen.floor.temperature'));
  assert.ok(!amqpMatch('home.*', 'home')); // '*' requires a word
});

test('amqp: hash matches zero or more words, anywhere', () => {
  assert.ok(amqpMatch('home.#', 'home.kitchen.temperature'));
  assert.ok(amqpMatch('home.#', 'home')); // zero words
  assert.ok(amqpMatch('#', 'anything.at.all'));
  assert.ok(amqpMatch('home.#.temperature', 'home.kitchen.floor.temperature'));
  assert.ok(amqpMatch('home.#.temperature', 'home.temperature')); // '#' as zero words
  assert.ok(!amqpMatch('home.#.temperature', 'home.kitchen.light'));
});
