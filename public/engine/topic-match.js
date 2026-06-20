/*
 * Topic matching helpers for MQTT and AMQP wildcard rules.
 * Author: HAMAILI Ahmed-Imad
 */

// Topic and routing-key matching.
//
// MQTT and AMQP both have wildcards, but they are NOT the same, which trips a
// lot of people up:
//
//   MQTT  uses '/' as the separator, '+' for one level, '#' for the rest.
//   AMQP  uses '.' as the separator, '*' for one word,  '#' for zero or more.
//
// AMQP's '#' can also sit anywhere in the pattern, so that one needs a real
// recursive match rather than a single pass.

// mqttMatch reports whether an MQTT subscription filter matches a topic.
export function mqttMatch(filter, topic) {
  const f = filter.split('/');
  const t = topic.split('/');

  // Topics beginning with '$' (e.g. $SYS) are not caught by a leading wildcard.
  if ((f[0] === '#' || f[0] === '+') && t[0].startsWith('$')) {
    return false;
  }

  let i = 0;
  for (; i < f.length; i++) {
    if (f[i] === '#') {
      return i === f.length - 1; // '#' is only legal as the final level
    }
    if (i >= t.length) {
      return false;
    }
    if (f[i] === '+') {
      continue;
    }
    if (f[i] !== t[i]) {
      return false;
    }
  }
  return i === t.length;
}

// amqpMatch reports whether an AMQP topic-exchange binding key matches a
// message routing key.
export function amqpMatch(binding, key) {
  const b = binding.split('.');
  const k = key.split('.');

  const walk = (bi, ki) => {
    if (bi === b.length) {
      return ki === k.length;
    }
    if (b[bi] === '#') {
      // '#' swallows zero or more words, so try every split point.
      for (let n = ki; n <= k.length; n++) {
        if (walk(bi + 1, n)) {
          return true;
        }
      }
      return false;
    }
    if (ki === k.length) {
      return false;
    }
    if (b[bi] === '*' || b[bi] === k[ki]) {
      return walk(bi + 1, ki + 1);
    }
    return false;
  };

  return walk(0, 0);
}
