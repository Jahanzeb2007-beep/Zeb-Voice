import page from "./index.html";

const RTC = "https://rtc.live.cloudflare.com/v1";
const SEATS = 12;
const MAX_PEOPLE = 100; // ek room mein

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("websocket", { status: 426 });
      const room = (url.searchParams.get("room") || "lobby").slice(0, 30);
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(request);
    }
    return new Response(page, { headers: { "Content-Type": "text/html;charset=utf-8" } });
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    if (this.ctx.getWebSockets().length >= MAX_PEOPLE) return new Response("Room full", { status: 429 });
    const name = (new URL(request.url).searchParams.get("name") || "Mehman").slice(0, 20);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ name });
    this.broadcastState();
    return new Response(null, { status: 101, webSocket: client });
  }

  people(skip) {
    return this.ctx.getWebSockets().filter((w) => w !== skip).map((w) => w.deserializeAttachment());
  }

  send(msg, skip) {
    const text = JSON.stringify(msg);
    for (const w of this.ctx.getWebSockets()) {
      if (w !== skip) try { w.send(text); } catch {}
    }
  }

  broadcastState(skip) {
    const all = this.people(skip);
    const seats = Array(SEATS).fill(null);
    for (const p of all) if (p.seat != null) seats[p.seat] = { name: p.name, sid: p.live ? p.sid : null };
    this.send({ t: "state", seats, count: all.length }, skip);
  }

  update(ws, patch) {
    ws.serializeAttachment({ ...ws.deserializeAttachment(), ...patch });
  }

  async sfu(path, body, method = "POST") {
    const res = await fetch(`${RTC}/apps/${this.env.SFU_APP_ID}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.env.SFU_APP_TOKEN}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    const error = data.errorCode || data.tracks?.[0]?.errorCode;
    if (!res.ok || error) throw new Error(error || `SFU ${res.status}`);
    return data;
  }

  async webSocketMessage(ws, raw) {
    let m;
    try {
      m = JSON.parse(raw);
      ws.send(JSON.stringify({ id: m.id, ...(await this.handle(ws, m)) }));
    } catch (e) {
      ws.send(JSON.stringify({ id: m?.id, error: String(e.message) }));
    }
  }

  async handle(ws, m) {
    const me = ws.deserializeAttachment();
    if (m.t === "ice") {
      const res = await fetch(`${RTC}/turn/keys/${this.env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
      });
      return res.json();
    }
    if (m.t === "chat") {
      this.send({ t: "chat", name: me.name, text: String(m.text).slice(0, 200) });
    } else if (m.t === "push") {
      const seat = Number(m.seat);
      if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) throw new Error("Galat seat");
      if (me.seat != null || this.people(ws).some((p) => p.seat === seat)) throw new Error("Seat bhari hai");
      this.update(ws, { seat, live: false });
      try {
        const { sessionId } = await this.sfu("/sessions/new");
        const data = await this.sfu(`/sessions/${sessionId}/tracks/new`, {
          sessionDescription: { type: "offer", sdp: m.sdp },
          tracks: [{ location: "local", mid: m.mid, trackName: "mic" }],
        });
        this.update(ws, { sid: sessionId });
        this.broadcastState();
        return { answer: data.sessionDescription, sid: sessionId };
      } catch (e) {
        this.update(ws, { seat: null });
        this.broadcastState();
        throw e;
      }
    } else if (m.t === "live" || m.t === "leave") {
      this.update(ws, m.t === "live" ? { live: true } : { seat: null, sid: null, live: false });
      this.broadcastState();
    } else if (m.t === "pull") {
      // sirf isi room ke bolne walon ko suna ja sakta hai
      if (!this.people(ws).some((p) => p.live && p.sid === m.sid)) throw new Error("Speaker nahin mila");
      let { pull } = me;
      if (!pull) {
        pull = (await this.sfu("/sessions/new")).sessionId;
        this.update(ws, { pull });
      }
      const data = await this.sfu(`/sessions/${pull}/tracks/new`, {
        tracks: [{ location: "remote", sessionId: m.sid, trackName: "mic" }],
      });
      return { offer: data.sessionDescription };
    } else if (m.t === "answer" && me.pull) {
      await this.sfu(`/sessions/${me.pull}/renegotiate`, { sessionDescription: { type: "answer", sdp: m.sdp } }, "PUT");
    } else if (m.t === "state") {
      this.broadcastState();
    }
    return {};
  }

  webSocketClose(ws) { this.broadcastState(ws); }
  webSocketError(ws) { this.broadcastState(ws); }
}
