/*
 * CoAP model: confirmable requests, acknowledgements and retransmissions.
 * Author: HAMAILI Ahmed-Imad
 */

// Coap models the messaging layer of CoAP that the lab asks about: the
// difference between a Confirmable (CON) message, which the receiver must
// acknowledge, and a Non-confirmable (NON) message, which it does not.
//
// To keep the playground deterministic, delivery succeeds by default. Pass
// `dropFirst: true` on a confirmable request to show the retransmission that
// kicks in when the first ACK never comes back.
export class Coap {
  constructor(log) {
    this.log = log;
    this.mid = 0;
  }

  nextMid() {
    this.mid = (this.mid + 1) & 0xffff; // message IDs are 16-bit
    return this.mid;
  }

  token() {
    return Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  }

  // method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  request(from, to, method, path, opts = {}) {
    const { confirmable = true, payload = '', dropFirst = false } = opts;
    const mid = this.nextMid();
    const token = this.token();
    const kind = confirmable ? 'CON' : 'NON';

    this.log({ protocol: 'coap', type: 'request', from, to, method, path, mid, token, kind, payload });

    if (!confirmable) {
      // NON: delivered with no acknowledgement expected.
      this.log({ protocol: 'coap', type: 'deliver', from, to, mid, token, kind, note: 'no ACK expected' });
      return { mid, token, acked: false };
    }

    // CON: if the first copy is lost, the sender waits for the ACK timeout and
    // sends it again with the same message ID.
    if (dropFirst) {
      this.log({ protocol: 'coap', type: 'lost', from, to, mid, token, note: 'ACK timeout, retransmitting' });
      this.log({ protocol: 'coap', type: 'retransmit', from, to, method, path, mid, token, kind });
    }

    this.log({ protocol: 'coap', type: 'deliver', from, to, mid, token, kind });
    // ACK travels back carrying the response piggybacked on it.
    const responseCode = method === 'GET' ? '2.05 Content' : '2.04 Changed';
    const responseBody = method === 'GET' ? `value of ${path}` : '';
    this.log({ protocol: 'coap', type: 'ack', from: to, to: from, mid, token, code: responseCode, payload: responseBody });

    return { mid, token, acked: true, code: responseCode };
  }
}
