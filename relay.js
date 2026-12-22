/* FathomRelay - Dependency-free MQTT 3.1.1 over WebSocket (WSS) relay for Live Room & TV Mode.
 * Uses free public WSS brokers with automatic failover; multiplayer.js falls back to PeerJS if all relays fail.
 */
(function () {
  "use strict";

  const BROKERS = [
    { name: "HiveMQ", url: "wss://broker.hivemq.com:8884/mqtt" },
    { name: "EMQX", url: "wss://broker.emqx.io:8084/mqtt" },
  ];

  const PREFIX = "fathom-live/v1/";
  const KEEPALIVE_MS = 25000;
  const CONNECT_TIMEOUT_MS = 4000;

  const te = new TextEncoder();
  const td = new TextDecoder("utf-8");

  function concatBytes(parts) {
    let total = 0;
    for (let i = 0; i < parts.length; i++) total += parts[i].length;
    const out = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < parts.length; i++) {
      out.set(parts[i], off);
      off += parts[i].length;
    }
    return out;
  }

  function encRemLen(len) {
    const out = [];
    let n = len;
    do {
      let b = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) b |= 128;
      out.push(b);
    } while (n > 0);
    return new Uint8Array(out);
  }

  function encStr(str) {
    const bytes = te.encode(str);
    const out = new Uint8Array(2 + bytes.length);
    out[0] = (bytes.length >> 8) & 0xff;
    out[1] = bytes.length & 0xff;
    out.set(bytes, 2);
    return out;
  }

  function pktConnect(clientId) {
    const vh = concatBytes([encStr("MQTT"), new Uint8Array([4, 2, 0, 60])]);
    const pl = encStr(clientId);
    const body = concatBytes([vh, pl]);
    return concatBytes([new Uint8Array([0x10]), encRemLen(body.length), body]);
  }

  function pktSubscribe(pid, topic) {
    const vh = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const pl = concatBytes([encStr(topic), new Uint8Array([0])]);
    const body = concatBytes([vh, pl]);
    return concatBytes([new Uint8Array([0x82]), encRemLen(body.length), body]);
  }

  function pktPublish(topic, text) {
    const body = concatBytes([encStr(topic), te.encode(text)]);
    return concatBytes([new Uint8Array([0x30]), encRemLen(body.length), body]);
  }

  function pktPing() {
    return new Uint8Array([0xc0, 0x00]);
  }

  function pktDisconnect() {
    return new Uint8Array([0xe0, 0x00]);
  }

  function randId(prefix) {
    let s = "";
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return prefix + "_" + s;
  }

  function makeEmitter() {
    const map = {};
    return {
      on(ev, fn) {
        if (!map[ev]) map[ev] = [];
        map[ev].push(fn);
      },
      off(ev, fn) {
        if (!map[ev]) return;
        map[ev] = map[ev].filter((f) => f !== fn);
      },
      emit(ev, ...args) {
        const list = map[ev];
        if (!list) return;
        for (let i = 0; i < list.length; i++) {
          try { list[i](...args); } catch (e) {}
        }
      },
    };
  }

  function openMqttSocket(broker, subTopic, clientId, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (typeof WebSocket === "undefined") {
        reject(new Error("WebSocket unavailable"));
        return;
      }
      let settled = false;
      let closed = false;
      let pingTimer = null;
      let rxBuf = new Uint8Array(0);
      const onMessageCbs = [];
      const onCloseCbs = [];

      const ws = new WebSocket(broker.url, ["mqtt"]);
      ws.binaryType = "arraybuffer";

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Relay connect timeout (" + broker.name + ")"));
      }, timeoutMs || CONNECT_TIMEOUT_MS);

      function cleanup() {
        if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
        if (!closed) {
          closed = true;
          try {
            if (ws.readyState === WebSocket.OPEN) ws.send(pktDisconnect());
          } catch (e) {}
          try { ws.close(); } catch (e) {}
        }
      }

      function publishJson(topic, obj) {
        if (closed || ws.readyState !== WebSocket.OPEN) return false;
        try {
          ws.send(pktPublish(topic, JSON.stringify(obj)));
          return true;
        } catch (e) {
          return false;
        }
      }

      function handlePacket(hdr, body) {
        const type = hdr >> 4;
        if (type === 2) {
          // CONNACK
          if (body.length >= 2 && body[1] === 0) {
            try { ws.send(pktSubscribe(1, subTopic)); } catch (e) {}
          } else if (!settled) {
            settled = true;
            clearTimeout(timer);
            cleanup();
            reject(new Error("Relay rejected connection (" + broker.name + ")"));
          }
        } else if (type === 9) {
          // SUBACK
          if (!settled) {
            if (body.length >= 3 && body[2] === 0x80) {
              settled = true;
              clearTimeout(timer);
              cleanup();
              reject(new Error("Relay subscribe failed (" + broker.name + ")"));
            } else {
              settled = true;
              clearTimeout(timer);
              pingTimer = setInterval(() => {
                if (!closed && ws.readyState === WebSocket.OPEN) {
                  try { ws.send(pktPing()); } catch (e) {}
                }
              }, KEEPALIVE_MS);
              resolve({
                publishJson,
                onMessage(fn) { onMessageCbs.push(fn); },
                onClose(fn) { onCloseCbs.push(fn); },
                close: cleanup,
                isOpen() { return !closed && ws.readyState === WebSocket.OPEN; },
              });
            }
          }
        } else if (type === 3) {
          // PUBLISH
          const qos = (hdr >> 1) & 0x03;
          if (body.length < 2) return;
          const tLen = (body[0] << 8) | body[1];
          let pos = 2 + tLen;
          if (qos > 0) pos += 2;
          if (pos > body.length) return;
          const payloadStr = td.decode(body.subarray(pos));
          let parsed = null;
          try { parsed = JSON.parse(payloadStr); } catch (e) { return; }
          for (let i = 0; i < onMessageCbs.length; i++) {
            try { onMessageCbs[i](parsed); } catch (e) {}
          }
        }
      }

      ws.onopen = () => {
        try { ws.send(pktConnect(clientId)); } catch (e) {}
      };

      ws.onmessage = (ev) => {
        const chunk = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : null;
        if (!chunk || !chunk.length) return;
        rxBuf = rxBuf.length ? concatBytes([rxBuf, chunk]) : chunk;

        while (rxBuf.length >= 2) {
          let mul = 1;
          let remLen = 0;
          let idx = 1;
          let complete = false;
          while (idx < rxBuf.length && idx <= 4) {
            const b = rxBuf[idx];
            remLen += (b & 127) * mul;
            mul *= 128;
            idx++;
            if ((b & 128) === 0) { complete = true; break; }
          }
          if (!complete) break;
          const totalLen = idx + remLen;
          if (rxBuf.length < totalLen) break;
          const hdr = rxBuf[0];
          const body = rxBuf.subarray(idx, totalLen);
          rxBuf = rxBuf.subarray(totalLen);
          handlePacket(hdr, body);
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          cleanup();
          reject(new Error("Relay socket error (" + broker.name + ")"));
        }
      };

      ws.onclose = () => {
        if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error("Relay closed before ready (" + broker.name + ")"));
        } else if (!closed) {
          closed = true;
          for (let i = 0; i < onCloseCbs.length; i++) {
            try { onCloseCbs[i](); } catch (e) {}
          }
        }
      };
    });
  }

  async function openHost(code, opts) {
    const cleanCode = String(code || "").toUpperCase();
    const toHostTopic = PREFIX + cleanCode + "/to-host";
    const timeoutMs = (opts && opts.timeoutMs) || CONNECT_TIMEOUT_MS;
    let lastErr = null;

    for (let i = 0; i < BROKERS.length; i++) {
      const broker = BROKERS[i];
      try {
        const hostId = randId("fh");
        const sock = await openMqttSocket(broker, toHostTopic, hostId, timeoutMs);
        const peerEm = makeEmitter();
        const virtualConns = new Map();
        let destroyed = false;

        function onBeforeUnload() {
          if (!destroyed) hostPeer.destroy();
        }
        if (typeof window !== "undefined" && window.addEventListener) {
          window.addEventListener("beforeunload", onBeforeUnload);
        }

        sock.onMessage((envelope) => {
          if (destroyed || !envelope || typeof envelope !== "object") return;
          const from = typeof envelope.from === "string" ? envelope.from : "";
          if (!from) return;

          if (envelope.sys === "leave") {
            const existing = virtualConns.get(from);
            if (existing) {
              existing.open = false;
              virtualConns.delete(from);
              existing._em.emit("close");
            }
            return;
          }

          let vconn = virtualConns.get(from);
          if (!vconn) {
            const em = makeEmitter();
            const replyTopic = PREFIX + cleanCode + "/to-client/" + from;
            vconn = {
              peer: from,
              open: true,
              _em: em,
              on: em.on,
              off: em.off,
              send(msg) {
                if (!vconn.open || destroyed) return;
                sock.publishJson(replyTopic, { payload: msg });
              },
              close() {
                if (!vconn.open) return;
                vconn.open = false;
                virtualConns.delete(from);
                em.emit("close");
              },
            };
            virtualConns.set(from, vconn);
            peerEm.emit("connection", vconn);
          }

          if ("payload" in envelope) {
            vconn._em.emit("data", envelope.payload);
          }
        });

        sock.onClose(() => {
          if (!destroyed) {
            peerEm.emit("close");
          }
        });

        const hostPeer = {
          transport: "relay",
          brokerIndex: i,
          brokerName: broker.name,
          code: cleanCode,
          on: peerEm.on,
          off: peerEm.off,
          destroy() {
            if (destroyed) return;
            destroyed = true;
            if (typeof window !== "undefined" && window.removeEventListener) {
              window.removeEventListener("beforeunload", onBeforeUnload);
            }
            virtualConns.forEach((vc, cid) => {
              vc.open = false;
              const replyTopic = PREFIX + cleanCode + "/to-client/" + cid;
              sock.publishJson(replyTopic, { sys: "host_close" });
            });
            virtualConns.clear();
            sock.close();
          },
        };

        return hostPeer;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("All live relays failed");
  }

  async function openClient(code, brokerIndex, opts) {
    const cleanCode = String(code || "").toUpperCase();
    const idx = typeof brokerIndex === "number" && brokerIndex >= 0 && brokerIndex < BROKERS.length ? brokerIndex : 0;
    const broker = BROKERS[idx];
    const clientId = randId("c");
    const toHostTopic = PREFIX + cleanCode + "/to-host";
    const toClientTopic = PREFIX + cleanCode + "/to-client/" + clientId;
    const timeoutMs = (opts && opts.timeoutMs) || CONNECT_TIMEOUT_MS;

    const sock = await openMqttSocket(broker, toClientTopic, clientId, timeoutMs);
    const connEm = makeEmitter();
    let destroyed = false;

    function onBeforeUnload() {
      if (!destroyed) clientPeer.destroy();
    }
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("beforeunload", onBeforeUnload);
    }

    const conn = {
      peer: "host",
      open: true,
      on: connEm.on,
      off: connEm.off,
      send(msg) {
        if (!conn.open || destroyed) return;
        sock.publishJson(toHostTopic, { from: clientId, payload: msg });
      },
      close() {
        if (!conn.open) return;
        conn.open = false;
        connEm.emit("close");
      },
    };

    sock.onMessage((envelope) => {
      if (destroyed || !envelope || typeof envelope !== "object") return;
      if (envelope.sys === "host_close") {
        conn.open = false;
        connEm.emit("close");
        return;
      }
      if ("payload" in envelope) {
        connEm.emit("data", envelope.payload);
      }
    });

    sock.onClose(() => {
      if (!destroyed && conn.open) {
        conn.open = false;
        connEm.emit("close");
      }
    });

    const clientPeer = {
      transport: "relay",
      brokerIndex: idx,
      brokerName: broker.name,
      clientId,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (typeof window !== "undefined" && window.removeEventListener) {
          window.removeEventListener("beforeunload", onBeforeUnload);
        }
        try {
          sock.publishJson(toHostTopic, { from: clientId, sys: "leave" });
        } catch (e) {}
        conn.open = false;
        sock.close();
      },
    };

    return { peer: clientPeer, conn, brokerIndex: idx, brokerName: broker.name };
  }

  function brokerOrder(preferredIndex) {
    const order = [];
    const pref = parseInt(preferredIndex, 10);
    if (!isNaN(pref) && pref >= 0 && pref < BROKERS.length) order.push(pref);
    for (let i = 0; i < BROKERS.length; i++) {
      if (!order.includes(i)) order.push(i);
    }
    return order;
  }

  const api = {
    BROKERS,
    openHost,
    openClient,
    brokerOrder,
  };

  if (typeof window !== "undefined") window.FathomRelay = api;
  if (typeof globalThis !== "undefined") globalThis.FathomRelay = api;
})();
