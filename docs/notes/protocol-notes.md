# Protocol notes

**Author:** HAMAILI Ahmed-Imad

These notes describe the behaviour modelled by Switchboard.

## MQTT

MQTT clients do not send application messages directly to each other. A publisher sends a topic and a payload to the broker. The broker compares the topic with every subscriber filter and forwards the message to the matching subscribers.

A filter such as `home/+/temperature` accepts exactly one level between `home` and `temperature`. A filter such as `home/#` accepts anything under `home`, including deeper paths.

Retained messages are represented by storing the latest retained payload per topic. When a new subscription matches that topic, the retained payload is delivered immediately.

QoS is represented as a packet sequence:

- QoS 0: `PUBLISH`
- QoS 1: `PUBLISH -> PUBACK`
- QoS 2: `PUBLISH -> PUBREC -> PUBREL -> PUBCOMP`

## AMQP

AMQP is modelled with three parts:

- exchanges receive published messages
- bindings connect exchanges to queues
- queues keep messages until a consumer receives them

Direct exchanges match exact routing keys. Topic exchanges use `*` for one word and `#` for zero or more words. Fanout exchanges copy the message to all bound queues.

## STOMP

STOMP is modelled as a frame-based protocol with destinations. A client subscribes to a destination, another client sends a frame to that destination, and the broker forwards the body to each subscriber.

Transactions are represented by buffering messages until `COMMIT`. If `ABORT` is called, the buffered messages are dropped.

## CoAP

CoAP requests are modelled with message IDs and tokens. A confirmable request expects an acknowledgement. If the first packet is lost, the request is retransmitted and then acknowledged.

A non-confirmable request is sent without waiting for acknowledgement.

## Interop

The interop chapter uses a simple canonical address form.

```txt
MQTT:  home/kitchen/temperature
Core:  home.kitchen.temperature
STOMP: /topic/home.kitchen.temperature
```

This makes it possible to demonstrate the idea of bridging without running multiple brokers.
