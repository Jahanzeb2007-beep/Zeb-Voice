use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use worker::*;

const RTC: &str = "https://rtc.live.cloudflare.com/v1";
const PAGE: &str = include_str!("../index.html");
const SEATS: usize = 12; // web page and unlisted rooms
const HOST_SEAT: usize = 2; // middle of the top row
const MAX_PEOPLE: usize = 100;
mod family;
mod store;
mod games;
mod recharge;
mod auth;
mod roles;
mod gifts;
mod clubs;
mod data;
// Free daily exchange rates (the app shows the credit they ask for).
const RATES: &str = "https://open.er-api.com/v6/latest/USD";
const FAMILY_COST: u64 = 100_000;
// New accounts start empty and get coins from coin sellers.
const START_COINS: u64 = 0;
// Owner, Official, Official Coin Seller and the App CS start with this and get 10x of every gift back.
const STAFF_SEED: u64 = 10_000_000_000;

fn directory(env: &Env) -> Result<Stub> {
    env.durable_object("DIR")?.id_from_name("main")?.get_stub()
}

fn uid_of(token: &str) -> String {
    Sha256::digest(token.as_bytes()).iter().take(12).map(|b| format!("{b:02x}")).collect()
}

fn query(url: &Url, key: &str) -> Option<String> {
    url.query_pairs().find(|(k, _)| k == key).map(|(_, v)| v.into_owned())
}

fn cut(v: &str, n: usize) -> String {
    v.trim().chars().take(n).collect()
}

fn fail(message: &str, status: u16) -> Result<Response> {
    Ok(Response::from_json(&json!({ "error": message }))?.with_status(status))
}

#[event(fetch)]
async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let url = req.url()?;
    if url.path().starts_with("/api/") {
        return directory(&env)?.fetch_with_request(req).await;
    }
    if url.path() == "/ws" {
        let room = cut(&query(&url, "room").unwrap_or_else(|| "lobby".into()), 30);
        return env.durable_object("ROOM")?.id_from_name(&room)?.get_stub()?.fetch_with_request(req).await;
    }
    match url.path() {
        "/about" => Response::from_html(include_str!("../pages/about.html")),
        "/privacy" => Response::from_html(include_str!("../pages/privacy.html")),
        "/terms" => Response::from_html(include_str!("../pages/terms.html")),
        _ => Response::from_html(PAGE),
    }
}

type Fans = std::collections::BTreeMap<String, (String, u64)>;

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Pk { peer: String, ends: u64, mine: u64, theirs: u64, told: u64, team: bool, red: Fans, blue: Fans }
impl Pk {
    fn view(&self) -> Value {
        let top = |f: &Fans| { let mut l: Vec<_> = f.values().collect(); l.sort_by(|a, b| b.1.cmp(&a.1)); l.into_iter().take(3).map(|x| json!({ "name": x.0, "points": x.1 })).collect::<Vec<_>>() };
        let now = Date::now().as_millis();
        json!({ "t": "pk", "mine": self.mine, "theirs": self.theirs, "left": self.ends.saturating_sub(now), "team": self.team, "red": top(&self.red), "blue": top(&self.blue) })
    }
}

#[derive(Serialize, Deserialize)]
struct Bag { owner: String, amount: u64, at: u64, grabs: Vec<(String, bool, u64)>, #[serde(default)] room: String }

/// Taps for the Pulse round and Echo-Duel: uid -> (name, taps, last message time).
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Pulse { ends: u64, done: bool, told: u64, taps: std::collections::BTreeMap<String, (String, u64, u64)> }
impl Pulse {
    fn top(&self) -> Option<(&String, &(String, u64, u64))> { self.taps.iter().max_by_key(|x| x.1.1) }
}

/// Gift timer: points each person received while it runs.
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Score { ends: u64, points: std::collections::BTreeMap<String, u64>, names: std::collections::BTreeMap<String, String> }
impl Score {
    fn view(&self) -> Value { json!({ "t": "score", "left": self.ends.saturating_sub(Date::now().as_millis()), "points": self.points, "names": self.names }) }
}

/// Room trophy: one row for each sender and hour, kept for 7 days.
#[derive(Serialize, Deserialize, Clone)]
struct Tip { h: u64, uid: String, name: String, points: u64 }
fn hour() -> u64 { Date::now().as_millis() / 3_600_000 }
fn board(tips: &[Tip], hours: u64) -> (u64, Vec<Value>) {
    let from = hour().saturating_sub(hours - 1);
    let mut sum = std::collections::BTreeMap::<&str, (&str, u64)>::new();
    for t in tips.iter().filter(|t| t.h >= from) {
        let e = sum.entry(&t.uid).or_insert((&t.name, 0));
        *e = (&t.name, e.1.saturating_add(t.points));
    }
    let total = sum.values().map(|v| v.1).sum();
    let mut list: Vec<_> = sum.into_iter().collect();
    list.sort_by(|a, b| b.1 .1.cmp(&a.1 .1));
    (total, list.into_iter().take(20).map(|(uid, v)| json!({ "uid": uid, "name": v.0, "points": v.1 })).collect())
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct Person {
    id: String,
    name: String,
    room: String,
    uid: Option<String>,
    seat: Option<usize>,
    sid: Option<String>,
    live: bool,
    #[serde(default)]
    rank: String,
    since: u64,
    pull: Option<String>,
    #[serde(default)]
    purse: u64, // coins already taken from the account, waiting to be gifted
    #[serde(default)]
    crole: String, // owner, deputy or admin of this room
    #[serde(default)]
    staff: String, // the role really given in this room (the app Owner gets none here)
    #[serde(default)]
    muted: bool,
    #[serde(default)]
    peer_pull: Option<String>, // SFU session for the other room during a PK
    #[serde(default)]
    music: bool, // only one person in a room at a time
}

fn person(ws: &WebSocket) -> Person {
    ws.deserialize_attachment::<Person>().ok().flatten().unwrap_or_default()
}

#[durable_object]
pub struct Room {
    state: State,
    env: Env,
}

impl DurableObject for Room {
    fn new(state: State, env: Env) -> Self {
        if let Ok(pair) = WebSocketRequestResponsePair::new("ping", "pong") {
            state.set_websocket_auto_response(&pair);
        }
        Self { state, env }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let at = req.url()?;
        // Audio PK: who is speaking here, asked by the other room.
        if at.path() == "/sids" {
            let list: Vec<Value> = self.people(None).iter().filter(|(_, p)| p.live && !p.muted).take(2)
                .map(|(_, p)| json!({ "id": format!("{}|{}", uuid_safe(&p.room), p.id), "sid": p.sid })).collect();
            return Response::from_json(&list);
        }
        // Audio PK: connection details coming from the other room.
        if at.path() == "/rtc" {
            let (to, from) = (query(&at, "to").unwrap_or_default(), query(&at, "from").unwrap_or_default());
            let data: Value = serde_json::from_str(&req.text().await?).unwrap_or_default();
            for (ws, p) in self.people(None) {
                if p.id == to  { ws.send_with_str(json!({ "t": "p2p", "from": from, "data": data }).to_string()).ok(); }
            }
            return Response::ok("");
        }
        if at.path() == "/pk" {
            let get = |k: &str| query(&at, k).unwrap_or_default();
            let (from, kind, v) = (get("from"), get("kind"), get("v").parse::<u64>().unwrap_or(0));
            if kind == "invite" {
                self.state.storage().put("pkask", &from).await?;
                self.send(json!({ "t": "pkask", "from": from }), None);
            } else if kind == "start" {
                self.pk_start(&from, v).await?;
            } else if kind == "stop" {
                if let Some(mut pk) = self.state.storage().get::<Pk>("pk").await? {
                    if pk.peer == from {
                        pk.ends = pk.ends.min(Date::now().as_millis());
                        self.state.storage().put("pk", &pk).await?;
                        self.send(pk.view(), None);
                        self.pk_flag(0).await;
                    }
                }
            } else if let Some(mut pk) = self.state.storage().get::<Pk>("pk").await? {
                if pk.peer == from {
                    pk.theirs = pk.theirs.max(v);
                    self.state.storage().put("pk", &pk).await?;
                    self.send(pk.view(), None);
                }
            }
            return Response::ok("");
        }
        if at.path() == "/announce" {
            let kind = query(&at, "kind").unwrap_or_default();
            if kind == "pk" {
                let busy = self.state.storage().get::<Pk>("pk").await?.is_some_and(|p| Date::now().as_millis() < p.ends);
                if !busy {
                    let from = query(&at, "room").unwrap_or_default();
                    self.state.storage().put("pkask", &from).await?;
                    self.send(json!({ "t": "pkask", "from": from }), None);
                }
            } else {
                self.send(json!({ "t": "banner", "room": query(&at, "room"), "amount": query(&at, "amount"), "kind": kind }), None);
            }
            return Response::ok("");
        }
        if req.headers().get("Upgrade")?.as_deref() != Some("websocket") {
            return Response::error("websocket", 426);
        }
        if self.state.get_websockets().len() >= MAX_PEOPLE {
            return Response::error("Room full", 429);
        }
        let url = req.url()?;
        let room = cut(&query(&url, "room").unwrap_or_else(|| "lobby".into()), 30);
        let mut name = query(&url, "name").unwrap_or_default();
        let mut uid = None;
        let mut rank = String::new();
        let mut crole = String::new();
        let mut staff = String::new();
        if let Some(token) = query(&url, "token") {
            let id = uid_of(&token);
            let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/user?uid={id}&room={}", uuid_safe(&room))).await?;
            let user = res.json::<Value>().await?;
            crole = user["crole"].as_str().unwrap_or("").to_string();
            staff = user["staff"].as_str().unwrap_or("").to_string();
            if let Some(username) = user["username"].as_str() {
                name = match user["tag"].as_str() { Some(t) if !t.is_empty() => format!("{} 【{t}】", cut(username, 20)), _ => username.into() };
                rank = user["rank"].as_str().unwrap_or("").to_string();
                uid = Some(id);
            }
        }
        let mut name = cut(&name, 34);
        if name.is_empty() {
            name = "Guest".into();
        }
        // Locked room: the password is checked here too, not only in the app.
        let ask = format!("https://dir/internal/access?room={}&uid={}&code={}", uuid_safe(&room), uid.as_deref().unwrap_or(""), uuid_safe(&query(&url, "code").unwrap_or_default()));
        let access = if room.len() != 24 { json!({ "ok": true }) } // only users' rooms can be locked
            else { directory(&self.env)?.fetch_with_str(&ask).await?.json::<Value>().await? };
        if access["ok"].as_bool() != Some(true) {
            // Someone already inside whose internet dropped may come back within a minute.
            let seen: u64 = match &uid { Some(u) => self.state.storage().get(&format!("seen:{u}")).await?.unwrap_or(0), None => 0 };
            if Date::now().as_millis() > seen + 60_000 { return Response::error("This room is locked", 403); }
        }
        let pair = WebSocketPair::new()?;
        self.state.accept_web_socket(&pair.server);
        let me = Person { id: uuid::Uuid::new_v4().to_string(), name, room, uid, rank, crole, staff, ..Default::default() };
        pair.server.serialize_attachment(&me)?;
        self.broadcast_state(None).await;
        let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/club?room={}", uuid_safe(&me.room))).await?;
        pair.server.send_with_str(res.text().await?).ok();
        if let Some(pk) = self.state.storage().get::<Pk>("pk").await? {
            if Date::now().as_millis() < pk.ends { pair.server.send_with_str(pk.view().to_string()).ok(); }
        }
        if let Some(bag) = self.state.storage().get::<Bag>("bag").await? {
            let left = (bag.at + 44_000).saturating_sub(Date::now().as_millis());
            pair.server.send_with_str(json!({ "t": "bag", "amount": bag.amount, "name": "Someone", "left": left }).to_string()).ok();
        }
        let tips: Vec<Tip> = self.state.storage().get("tips").await?.unwrap_or_default();
        pair.server.send_with_str(json!({ "t": "trophy", "total": board(&tips, 24).0 }).to_string()).ok();
        if let Some(score) = self.state.storage().get::<Score>("score").await? { pair.server.send_with_str(score.view().to_string()).ok(); }
        Response::from_websocket(pair.client)
    }

    async fn alarm(&self) -> Result<Response> {
        let Some(bag) = self.state.storage().get::<Bag>("bag").await? else { return Response::ok("") };
        self.state.storage().delete("bag").await?;
        // Mic sitters weigh more, early taps weigh more, the last 5 seconds get nothing.
        let n = bag.grabs.len() as u64;
        let weights: Vec<u64> = bag.grabs.iter().enumerate().map(|(i, g)| if g.2 >= 39_000 { 0 } else { (n - i as u64) * if g.1 { 3 } else { 2 } }).collect();
        let total: u64 = weights.iter().sum();
        let mut paid = 0;
        for (g, w) in bag.grabs.iter().zip(&weights) {
            let share = if total == 0 { 0 } else { bag.amount * w / total };
            paid += share;
            self.pay(&g.0, share).await;
        }
        self.pay(&bag.owner, bag.amount - paid).await;
        if !bag.room.is_empty() {
            directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/announce?room={}&amount={}&kind=burst", bag.room, bag.amount)).await.ok();
        }
        self.send(json!({ "t": "burst", "got": bag.grabs.iter().zip(&weights).map(|(g, w)| json!([g.0, if total == 0 { 0 } else { bag.amount * w / total }])).collect::<Vec<_>>() }), None);
        Response::ok("")
    }

    async fn websocket_message(&self, ws: WebSocket, message: WebSocketIncomingMessage) -> Result<()> {
        let WebSocketIncomingMessage::String(raw) = message else { return Ok(()) };
        let m: Value = serde_json::from_str(&raw).unwrap_or_default();
        let mut reply = match self.handle(&ws, &m).await {
            Ok(v) => v,
            Err(e) => json!({ "error": e.to_string() }),
        };
        reply["id"] = m["id"].clone();
        ws.send_with_str(reply.to_string())
    }

    async fn websocket_close(&self, ws: WebSocket, _code: usize, _reason: String, _clean: bool) -> Result<()> {
        let left = person(&ws);
        if let Some(u) = left.uid { self.state.storage().put(&format!("seen:{u}"), Date::now().as_millis()).await?; }
        let p = person(&ws);
        if let Some(uid) = &p.uid { self.pay(uid, p.purse).await; }
        self.mic_done(&person(&ws)).await;
        self.broadcast_state(Some(&person(&ws).id)).await;
        Ok(())
    }

    async fn websocket_error(&self, ws: WebSocket, _error: Error) -> Result<()> {
        self.mic_done(&person(&ws)).await;
        let mut gone = person(&ws);
        gone.since = 0;
        if let Some(uid) = gone.uid.clone() { self.pay(&uid, gone.purse).await; }
        gone.purse = 0;
        ws.serialize_attachment(&gone).ok();
        self.broadcast_state(Some(&gone.id)).await;
        Ok(())
    }
}

impl Room {
    async fn pk_tell(&self, peer: &str, from: &str, kind: &str, v: u64) -> Result<()> {
        let stub = self.env.durable_object("ROOM")?.id_from_name(peer)?.get_stub()?;
        stub.fetch_with_str(&format!("https://room/pk?from={from}&kind={kind}&v={v}")).await?;
        Ok(())
    }

    // Tells the room list, so Explore can show the PK medal.
    async fn pk_flag(&self, until: u64) {
        let Some(room) = self.state.get_websockets().first().map(|w| person(w).room) else { return };
        if let Ok(dir) = directory(&self.env) { dir.fetch_with_str(&format!("https://dir/internal/pkflag?room={}&until={until}", uuid_safe(&room))).await.ok(); }
    }

    async fn peer_speakers(&self) -> Result<Vec<Value>> {
        let now = Date::now().as_millis();
        let Some(pk) = self.state.storage().get::<Pk>("pk").await?.filter(|p| !p.team && now < p.ends) else { return Ok(Vec::new()) };
        let stub = self.env.durable_object("ROOM")?.id_from_name(&pk.peer)?.get_stub()?;
        stub.fetch_with_str("https://room/sids").await?.json().await
    }

    async fn pk_start(&self, peer: &str, ends: u64) -> Result<()> {
        let pk = Pk { peer: peer.into(), ends, team: peer.is_empty(), ..Default::default() };
        self.state.storage().put("pk", &pk).await?;
        self.pk_flag(ends).await;
        self.send(pk.view(), None);
        Ok(())
    }

    async fn lease(&self, ws: &WebSocket, uid: &str, need: u64, want: u64) -> Result<()> {
        let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/gift?uid={uid}&price={need}&want={want}")).await?;
        if res.status_code() != 200 { return Err(Error::RustError("Not enough Ruby".into())) }
        let got = res.json::<Value>().await?["got"].as_u64().unwrap_or(0);
        let mut p = person(ws);
        p.purse = p.purse.saturating_add(got);
        ws.serialize_attachment(&p)
    }

    async fn pay(&self, uid: &str, amount: u64) {
        if amount == 0 { return; }
        if let Ok(dir) = directory(&self.env) { dir.fetch_with_str(&format!("https://dir/internal/refund?uid={uid}&amount={amount}")).await.ok(); }
    }

    async fn mic_done(&self, p: &Person) {
        let Some(uid) = &p.uid else { return };
        if p.since == 0 { return; }
        let ms = Date::now().as_millis().saturating_sub(p.since);
        if let Ok(dir) = directory(&self.env) {
            dir.fetch_with_str(&format!("https://dir/internal/mic?uid={uid}&ms={ms}")).await.ok();
        }
    }

    fn people(&self, skip: Option<&str>) -> Vec<(WebSocket, Person)> {
        self.state
            .get_websockets()
            .into_iter()
            .map(|w| {
                let p = person(&w);
                (w, p)
            })
            .filter(|(_, p)| Some(p.id.as_str()) != skip)
            .collect()
    }

    // In a user's own room, others may take a mic or write only while its Owner, Deputy, an admin
    // or the app Owner is inside the room (on a mic or not).
    fn open_for(&self, me: &Person) -> bool {
        me.room.len() != 24 // ready-made and unlisted rooms have no personal owner
            || !me.crole.is_empty()
            || self.people(Some(&me.id)).iter().any(|(_, p)| !p.crole.is_empty())
    }

    fn send(&self, message: Value, skip: Option<&str>) {
        let text = message.to_string();
        for (ws, _) in self.people(skip) {
            let _ = ws.send_with_str(&text);
        }
    }

    // stores the live count and returns the owner's room settings (null for unlisted rooms)
    async fn room_info(&self, room: &str, count: usize) -> Value {
        let url = format!("https://dir/internal/count?room={}&n={count}", uuid_safe(room));
        let Ok(dir) = directory(&self.env) else { return Value::Null };
        match dir.fetch_with_str(&url).await {
            Ok(mut res) => res.json().await.unwrap_or_default(),
            Err(_) => Value::Null,
        }
    }

    async fn broadcast_state(&self, skip: Option<&str>) {
        let count = self.people(skip).len();
        let Some(room) = self.state.get_websockets().first().map(|w| person(w).room) else { return };
        let info = self.room_info(&room, count).await;
        let limit = seat_limit(&info);
        let people = self.people(skip);
        let mut seats = vec![Value::Null; limit];
        let mut members = Vec::new();
        for (ws, p) in &people {
            let mut p = p.clone();
            if p.seat.is_some_and(|i| i >= limit) {
                p.seat = None;
                p.sid = None;
                p.live = false;
                let _ = ws.serialize_attachment(&p);
            }
            if let Some(i) = p.seat {
                seats[i] = json!({ "id": p.id, "crole": p.crole, "rank": p.rank, "muted": p.muted, "name": p.name, "uid": p.uid, "sid": if p.live { p.sid.clone() } else { None } });
            }
            members.push(json!({ "music": p.music, "host": clubs::power(&p.staff) >= 2, "crole": p.crole, "rank": p.rank, "id": p.id, "name": p.name, "uid": p.uid }));
        }
        let locks: Vec<usize> = self.state.storage().get("locks").await.ok().flatten().unwrap_or_default();
        self.send(json!({ "t": "state", "locks": locks, "seats": seats, "people": members, "count": people.len(), "room": info }), skip);
    }

    async fn cloudflare(&self, url: String, key: &str, method: Method, body: Option<Value>) -> Result<Value> {
        let headers = Headers::new();
        headers.set("Authorization", &format!("Bearer {}", self.env.secret(key)?.to_string()))?;
        headers.set("Content-Type", "application/json")?;
        let mut init = RequestInit::new();
        init.with_method(method).with_headers(headers);
        if let Some(b) = body {
            init.with_body(Some(b.to_string().into()));
        }
        let mut res = Fetch::Request(Request::new_with_init(&url, &init)?).send().await?;
        let data: Value = res.json().await?;
        let error = data["errorCode"].as_str().or_else(|| data["tracks"][0]["errorCode"].as_str());
        if res.status_code() >= 300 || error.is_some() {
            return Err(Error::RustError(error.map(String::from).unwrap_or_else(|| format!("Cloudflare {}", res.status_code()))));
        }
        Ok(data)
    }

    async fn sfu(&self, path: &str, method: Method, body: Option<Value>) -> Result<Value> {
        let app = self.env.secret("SFU_APP_ID")?.to_string();
        self.cloudflare(format!("{RTC}/apps/{app}{path}"), "SFU_APP_TOKEN", method, body).await
    }

    async fn new_session(&self) -> Result<String> {
        let data = self.sfu("/sessions/new", Method::Post, None).await?;
        data["sessionId"].as_str().map(String::from).ok_or_else(|| Error::RustError("No session".into()))
    }

    async fn publish(&self, m: &Value) -> Result<(String, Value)> {
        let sid = self.new_session().await?;
        let body = json!({
            "sessionDescription": { "type": "offer", "sdp": m["sdp"] },
            "tracks": [{ "location": "local", "mid": m["mid"], "trackName": "mic" }],
        });
        let data = self.sfu(&format!("/sessions/{sid}/tracks/new"), Method::Post, Some(body)).await?;
        Ok((sid, data["sessionDescription"].clone()))
    }

    async fn handle(&self, ws: &WebSocket, m: &Value) -> Result<Value> {
        let mut me = person(ws);
        match m["t"].as_str().unwrap_or("") {
            "ice" => {
                let id = self.env.secret("TURN_KEY_ID")?.to_string();
                let url = format!("{RTC}/turn/keys/{id}/credentials/generate-ice-servers");
                return self.cloudflare(url, "TURN_KEY_API_TOKEN", Method::Post, Some(json!({ "ttl": 86400 }))).await;
            }
            "chat" => {
                if !self.open_for(&me) { return Err(Error::RustError("Room Owner, Deputy ya Admin room mein nahi hain, is liye message nahi ja sakta".into())) }
                let text = cut(m["text"].as_str().unwrap_or(""), 200);
                self.send(json!({ "t": "chat", "rank": me.rank, "name": me.name, "text": text, "uid": me.uid, "at": cut(m["at"].as_str().unwrap_or(""), 24) }), None);
            }
            "push" => {
                let limit = seat_limit(&self.room_info(&me.room, self.people(None).len()).await);
                me = person(ws);
                let seat = m["seat"].as_u64().map(|s| s as usize).filter(|s| *s < limit);
                let Some(seat) = seat else { return Err(Error::RustError("Invalid seat".into())) };
                if me.seat.is_some() || self.people(Some(&me.id)).iter().any(|(_, p)| p.seat == Some(seat)) {
                    return Err(Error::RustError("Seat is taken".into()));
                }
                let locks: Vec<usize> = self.state.storage().get("locks").await?.unwrap_or_default();
                if me.crole.is_empty() && locks.contains(&seat) { return Err(Error::RustError("This mic is locked".into())) }
                me = person(ws);
                if !self.open_for(&me) { return Err(Error::RustError("Room Owner, Deputy ya Admin room mein nahi hain, is liye mic nahi le sakte".into())) }
                if limit == 10 && seat == HOST_SEAT && clubs::power(&me.staff) < 2 { return Err(Error::RustError("Host seat is only for the Owner and Deputy Owner".into())) }
                me.seat = Some(seat);
                me.muted = false;
                me.live = false;
                ws.serialize_attachment(&me)?;
                let result = self.publish(m).await;
                let mut me = person(ws);
                match &result {
                    Ok((sid, _)) => {
                        me.sid = Some(sid.clone());
                        me.since = Date::now().as_millis();
                    }
                    Err(_) => me.seat = None,
                }
                ws.serialize_attachment(&me)?;
                self.broadcast_state(None).await;
                let (sid, answer) = result?;
                return Ok(json!({ "sid": sid, "answer": answer }));
            }
            // Already on a mic: change the chair, the voice connection stays.
            "move" => {
                let limit = seat_limit(&self.room_info(&me.room, self.people(None).len()).await);
                let locks: Vec<usize> = self.state.storage().get("locks").await?.unwrap_or_default();
                me = person(ws);
                let Some(seat) = m["seat"].as_u64().map(|s| s as usize).filter(|s| *s < limit) else { return Err(Error::RustError("Invalid seat".into())) };
                if me.seat.is_none() { return Err(Error::RustError("Take a mic first".into())) }
                if self.people(Some(&me.id)).iter().any(|(_, p)| p.seat == Some(seat)) { return Err(Error::RustError("Seat is taken".into())) }
                if me.crole.is_empty() && locks.contains(&seat) { return Err(Error::RustError("This mic is locked".into())) }
                if limit == 10 && seat == HOST_SEAT && clubs::power(&me.staff) < 2 { return Err(Error::RustError("Host seat is only for the Owner and Deputy Owner".into())) }
                me.seat = Some(seat);
                ws.serialize_attachment(&me)?;
                self.broadcast_state(None).await;
            }
            "score" => {
                if clubs::power(&me.crole) == 0 { return Err(Error::RustError("Only the room Owner, Deputy Owner or an admin can use the timer".into())) }
                let mins = m["mins"].as_u64().unwrap_or(0);
                if mins == 0 {
                    self.state.storage().delete("score").await?;
                    self.send(json!({ "t": "score", "off": true }), None);
                } else {
                    if mins > 60 || mins % 5 != 0 { return Err(Error::RustError("Choose a time".into())) }
                    let score = Score { ends: Date::now().as_millis() + mins * 60_000, ..Default::default() };
                    self.state.storage().put("score", &score).await?;
                    self.send(score.view(), None);
                }
            }
            "board" => {
                let tips: Vec<Tip> = self.state.storage().get("tips").await?.unwrap_or_default();
                let ((day_total, day), (week_total, week)) = (board(&tips, 24), board(&tips, 168));
                return Ok(json!({ "day": day, "dayTotal": day_total, "week": week, "weekTotal": week_total }));
            }
            t @ ("live" | "leave") => {
                if t == "live" {
                    me.live = me.seat.is_some();
                } else {
                    self.mic_done(&me).await;
                    me.since = 0;
                    me.seat = None;
                    me.sid = None;
                    me.live = false;
                    me.music = false;
                }
                ws.serialize_attachment(&me)?;
                self.broadcast_state(None).await;
            }
            "peers" => return Ok(json!({ "list": self.peer_speakers().await? })),
            "pull" if m["peer"].as_bool() == Some(true) => {
                let sid = m["sid"].as_str().unwrap_or("");
                if !self.peer_speakers().await?.iter().any(|x| x["sid"].as_str() == Some(sid)) { return Err(Error::RustError("Speaker not found".into())) }
                let pull = match me.peer_pull.filter(|_| m["fresh"].as_bool() != Some(true)) {
                    Some(p) => p,
                    None => {
                        let p = self.new_session().await?;
                        let mut me = person(ws);
                        me.peer_pull = Some(p.clone());
                        ws.serialize_attachment(&me)?;
                        p
                    }
                };
                let body = json!({ "tracks": [{ "location": "remote", "sessionId": sid, "trackName": "mic" }] });
                let data = self.sfu(&format!("/sessions/{pull}/tracks/new"), Method::Post, Some(body)).await?;
                return Ok(json!({ "offer": data["sessionDescription"] }));
            }
            "pull" => {
                let sid = m["sid"].as_str().unwrap_or("");
                if !self.people(Some(&me.id)).iter().any(|(_, p)| p.live && p.sid.as_deref() == Some(sid)) {
                    return Err(Error::RustError("Speaker not found".into()));
                }
                let pull = match me.pull {
                    Some(p) => p,
                    None => {
                        let p = self.new_session().await?;
                        let mut me = person(ws);
                        me.pull = Some(p.clone());
                        ws.serialize_attachment(&me)?;
                        p
                    }
                };
                let body = json!({ "tracks": [{ "location": "remote", "sessionId": sid, "trackName": "mic" }] });
                let data = self.sfu(&format!("/sessions/{pull}/tracks/new"), Method::Post, Some(body)).await?;
                return Ok(json!({ "offer": data["sessionDescription"] }));
            }
            // The listener moved back to phone to phone: the next pull gets a new session.
            "unpull" => {
                me.pull = None;
                ws.serialize_attachment(&me)?;
            }
            "answer" => {
                if let Some(pull) = if m["peer"].as_bool() == Some(true) { me.peer_pull } else { me.pull } {
                    let body = json!({ "sessionDescription": { "type": "answer", "sdp": m["sdp"] } });
                    self.sfu(&format!("/sessions/{pull}/renegotiate"), Method::Put, Some(body)).await?;
                }
            }
            "emoji" => {
                let id = m["emoji"].as_u64().unwrap_or(u64::MAX);
                if me.seat.is_none() || id >= 96 { return Err(Error::RustError("Emoji ke liye mic par aana zaroori hai".into())) }
                self.send(json!({ "t": "emoji", "emoji": id, "uid": me.uid }), None);
            }
            "gift" => {
                let id = m["gift"].as_u64().unwrap_or(u64::MAX);
                let Some(uid) = me.uid.clone() else { return Err(Error::RustError("Sign in to send gifts".into())) };
                let n = m["n"].as_u64().unwrap_or(1).clamp(1, 9999);
                let Some(price) = gifts::price(id).and_then(|p| p.checked_mul(n)) else { return Err(Error::RustError("Unknown gift".into())) };
                let to = m["to"].as_str().unwrap_or("");
                if to == uid { return Err(Error::RustError("You cannot send a gift to yourself".into())) }
                let Some((_, other)) = self.people(None).into_iter().find(|(_, p)| p.uid.as_deref() == Some(to)) else { return Err(Error::RustError("This person left the room".into())) };
                if person(ws).purse < price { self.lease(ws, &uid, price, price.saturating_mul(20)).await?; }
                let mut p = person(ws); // no await from here to the save, so two gifts cannot spend the same coins
                let Some(left) = p.purse.checked_sub(price) else { return Err(Error::RustError("Not enough Ruby".into())) };
                p.purse = left;
                ws.serialize_attachment(&p)?;
                if let Some(mut pk) = self.state.storage().get::<Pk>("pk").await? {
                    let now = Date::now().as_millis();
                    if now < pk.ends {
                        // Gifts in the last 30 seconds count double.
                        let points = if pk.ends - now <= 30_000 { price.saturating_mul(2) } else { price };
                        // In a team PK the side is the mic of the person who gets the gift.
                        let blue = pk.team && other.seat.is_some_and(|s| (4..8).contains(&s));
                        if !pk.team || blue || other.seat.is_some_and(|s| s < 5) {
                            if blue { pk.theirs = pk.theirs.saturating_add(points); } else { pk.mine = pk.mine.saturating_add(points); }
                            let fan = if blue { &mut pk.blue } else { &mut pk.red }.entry(uid.clone()).or_insert((me.name.clone(), 0));
                            fan.1 = fan.1.saturating_add(points);
                        }
                        // Tell the other room at most every 3 seconds, to save requests.
                        let tell = !pk.team && now >= pk.told + 3_000;
                        if tell { pk.told = now; }
                        self.state.storage().put("pk", &pk).await?;
                        self.send(pk.view(), None);
                        if tell { self.pk_tell(&pk.peer, &uuid_safe(&me.room), "score", pk.mine).await?; }
                    }
                }
                let lion = me.rank.starts_with("lion"); // unlimited coins never become anyone's earnings
                if !lion { self.pay(to, price / 25).await; } // free gifts pay nothing
                let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/gifted?uid={uid}&to={to}&room={}&amount={}", uuid_safe(&me.room), if lion { 0 } else { price })).await?;
                self.send(res.json::<Value>().await?, None);
                // Points are for the timer and trophy only; they never move coins.
                // 1000 Ruby = 40 points, and the receiver gets 40 Ruby.
                let points = if price > 0 { price / 25 } else { gifts::points(id).saturating_mul(n) };
                if let Some(mut score) = self.state.storage().get::<Score>("score").await? {
                    if Date::now().as_millis() < score.ends {
                        let got = score.points.entry(to.to_string()).or_insert(0);
                        *got = got.saturating_add(points);
                        score.names.insert(to.to_string(), other.name.clone());
                        self.state.storage().put("score", &score).await?;
                        self.send(score.view(), None);
                    }
                }
                let mut tips: Vec<Tip> = self.state.storage().get("tips").await?.unwrap_or_default();
                let now = hour();
                tips.retain(|t| t.h + 168 > now);
                match tips.iter_mut().find(|t| t.h == now && t.uid == uid) {
                    Some(t) => t.points = t.points.saturating_add(points),
                    None => tips.push(Tip { h: now, uid: uid.clone(), name: me.name.clone(), points }),
                }
                if tips.len() > 700 { tips.remove(0); }
                self.state.storage().put("tips", &tips).await?;
                self.send(json!({ "t": "trophy", "total": board(&tips, 24).0 }), None);
                self.send(json!({ "t": "gift", "gift": id, "n": n, "rank": me.rank, "name": me.name, "to": other.name, "uid": to }), None);
            }
            // Room Owner, Deputy Owner and admins manage the mics.
            // Passes P2P connection details to one person in this room.
            "p2p" => {
                let to = m["to"].as_str().unwrap_or("");
                if m["data"].to_string().len() > 20000 { return Err(Error::RustError("Too large".into())) }
                if to.contains('|') {
                    let now = Date::now().as_millis();
                    let Some(pk) = self.state.storage().get::<Pk>("pk").await?.filter(|p| !p.team && now < p.ends) else { return Ok(json!({})) };
                    let Some((room, id)) = to.split_once('|') else { return Ok(json!({})) };
                    if room != pk.peer { return Ok(json!({})) }
                    let mut init = RequestInit::new();
                    init.with_method(Method::Post).with_body(Some(m["data"].to_string().into()));
                    let url = format!("https://room/rtc?to={id}&from={}|{}", uuid_safe(&me.room), me.id);
                    let stub = self.env.durable_object("ROOM")?.id_from_name(&pk.peer)?.get_stub()?;
                    stub.fetch_with_request(Request::new_with_init(&url, &init)?).await?;
                    return Ok(json!({}));
                }
                for (other, p) in self.people(Some(&me.id)) {
                    if p.id == to { other.send_with_str(json!({ "t": "p2p", "from": me.id, "data": m["data"] }).to_string()).ok(); }
                }
            }
            "music" => {
                let on = m["on"].as_bool() == Some(true);
                if on && self.people(Some(&me.id)).iter().any(|(_, p)| p.music) { return Err(Error::RustError("Music is already playing in this room".into())) }
                me.music = on;
                ws.serialize_attachment(&me)?;
                self.broadcast_state(None).await;
            }
            "stage" => {
                if clubs::power(&me.crole) == 0 { return Err(Error::RustError("Only the room Owner, Deputy Owner or an admin can start a Pulse round".into())) }
                let now = Date::now().as_millis();
                if self.state.storage().get::<Pulse>("pulse").await?.is_some_and(|p| now < p.ends) { return Err(Error::RustError("A round is already running".into())) }
                self.state.storage().put("pulse", &Pulse { ends: now + 90_000, ..Default::default() }).await?;
                self.send(json!({ "t": "stage", "left": 90_000 }), None);
            }
            "pulse" => {
                let Some(uid) = me.uid.clone() else { return Ok(json!({})) };
                let now = Date::now().as_millis();
                let echo = self.state.storage().get::<Pk>("pk").await?.is_some_and(|p| now < p.ends && p.ends - now <= 45_000);
                let mut pulse = self.state.storage().get::<Pulse>("pulse").await?.unwrap_or_default();
                // Lock window of a round: 30 s to 15 s before the end.
                let lock = pulse.ends > now && (15_000..=30_000).contains(&(pulse.ends - now));
                if !lock && !echo { return Ok(json!({})) }
                // An old round's taps do not carry into a later Echo-Duel.
                if now > pulse.ends + 60_000 { pulse = Pulse { ends: now, done: true, ..Default::default() }; }
                let entry = pulse.taps.entry(uid).or_insert((me.name.clone(), 0, 0));
                if now < entry.2 + 800 { return Ok(json!({})) }
                entry.1 += m["n"].as_u64().unwrap_or(0).min(15);
                entry.2 = now;
                if now >= pulse.told + 1_000 {
                    pulse.told = now;
                    let total: u64 = pulse.taps.values().map(|x| x.1).sum();
                    self.send(json!({ "t": "pulse", "total": total, "top": pulse.top().map(|x| x.1.0.clone()) }), None);
                }
                self.state.storage().put("pulse", &pulse).await?;
            }
            // The winner is invited to a free mic. No Ruby moves.
            "stageend" => {
                let Some(mut pulse) = self.state.storage().get::<Pulse>("pulse").await? else { return Ok(json!({})) };
                if pulse.done || Date::now().as_millis() + 16_000 < pulse.ends { return Ok(json!({})) }
                pulse.done = true;
                self.state.storage().put("pulse", &pulse).await?;
                let Some((uid, best)) = pulse.top() else { return Ok(json!({})) };
                self.send(json!({ "t": "stagewin", "name": best.0 }), None);
                let limit = seat_limit(&self.room_info(&me.room, self.people(None).len()).await);
                let locks: Vec<usize> = self.state.storage().get("locks").await?.unwrap_or_default();
                let people = self.people(None);
                let free = (0..limit).find(|i| *i != HOST_SEAT && !locks.contains(i) && !people.iter().any(|(_, p)| p.seat == Some(*i)));
                if let Some(seat) = free {
                    for (other, p) in &people {
                        if p.uid.as_ref() == Some(uid) && p.seat.is_none() { other.send_with_str(json!({ "t": "micinvite", "seat": seat, "from": "Pulse round" }).to_string()).ok(); }
                    }
                }
            }
            "muted" => {
                me.muted = m["on"].as_bool() == Some(true);
                ws.serialize_attachment(&me)?;
                self.broadcast_state(None).await;
            }
            // My frame changed: everyone reloads it now.
            "frame" => {
                if let Some(uid) = &me.uid { self.send(json!({ "t": "frame", "uid": uid, "photo": m["photo"].as_bool() == Some(true) }), None); }
            }
            "lock" | "invite" => {
                if clubs::power(&me.crole) == 0 { return Err(Error::RustError("Only the room Owner, Deputy Owner or an admin can do this".into())) }
                let seat = m["seat"].as_u64().unwrap_or(99) as usize;
                if seat >= 12 { return Err(Error::RustError("Invalid seat".into())) }
                let mut locks: Vec<usize> = self.state.storage().get("locks").await?.unwrap_or_default();
                let lock = m["t"] == "lock" && m["on"].as_bool() == Some(true);
                locks.retain(|s| *s != seat);
                if lock { locks.push(seat); }
                self.state.storage().put("locks", &locks).await?;
                if m["t"] == "invite" {
                    let uid = m["uid"].as_str().unwrap_or("");
                    for (other, p) in self.people(None) {
                        if p.uid.as_deref() == Some(uid) { other.send_with_str(json!({ "t": "micinvite", "seat": seat, "from": me.name }).to_string()).ok(); }
                    }
                }
                self.broadcast_state(None).await;
            }
            "drop" => {
                let uid = m["uid"].as_str().unwrap_or("");
                for (other, p) in self.people(None) {
                    if p.uid.as_deref() != Some(uid) || p.seat.is_none() { continue; }
                    let boss = |rank: &str| rank.starts_with("owner"); // the app Owner is above every rule
                    if !boss(&me.rank) && (boss(&p.rank) || clubs::power(&me.crole) <= clubs::power(&p.crole)) { return Err(Error::RustError("You cannot remove this person".into())) }
                    self.mic_done(&p).await;
                    let mut gone = person(&other);
                    (gone.seat, gone.sid, gone.live, gone.since) = (None, None, false, 0);
                    gone.music = false;
                    other.serialize_attachment(&gone)?;
                    other.send_with_str(json!({ "t": "dropped" }).to_string()).ok();
                }
                self.broadcast_state(None).await;
            }
            // After the Owner changes a role.
            "roles" => {
                let room = uuid_safe(&me.room);
                for (other, p) in self.people(None) {
                    let Some(uid) = p.uid else { continue };
                    let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/user?uid={uid}&room={room}")).await?;
                    let fresh_role = res.json::<Value>().await?;
                    let mut fresh = person(&other);
                    fresh.crole = fresh_role["crole"].as_str().unwrap_or("").to_string();
                    fresh.staff = fresh_role["staff"].as_str().unwrap_or("").to_string();
                    other.serialize_attachment(&fresh)?;
                }
                self.broadcast_state(None).await;
            }
            "bag" => {
                let amount = m["amount"].as_u64().unwrap_or(0);
                let Some(uid) = me.uid.clone() else { return Err(Error::RustError("Sign in first".into())) };
                if ![1_000_000, 2_000_000, 3_000_000].contains(&amount) { return Err(Error::RustError("Choose a bag".into())) }
                if self.state.storage().get::<Bag>("bag").await?.is_some() { return Err(Error::RustError("A bag is already open".into())) }
                if person(ws).purse < amount { self.lease(ws, &uid, amount, amount).await?; }
                let mut p = person(ws);
                p.purse = p.purse.checked_sub(amount).ok_or_else(|| Error::RustError("Not enough Ruby".into()))?;
                ws.serialize_attachment(&p)?;
                self.state.storage().put("bag", &Bag { owner: uid, amount, at: Date::now().as_millis(), grabs: Vec::new(), room: uuid_safe(&me.room) }).await?;
                self.state.storage().set_alarm(std::time::Duration::from_secs(44)).await?;
                self.send(json!({ "t": "bag", "amount": amount, "name": me.name }), None);
                directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/announce?room={}&amount={amount}", uuid_safe(&me.room))).await?;
            }
            "pk" if m["team"].as_bool() == Some(true) => {
                if clubs::power(&me.crole) == 0 { return Err(Error::RustError("Only the room Owner, Deputy Owner or an admin can start a team PK".into())) }
                if seat_limit(&self.room_info(&me.room, self.people(None).len()).await) < 8 { return Err(Error::RustError("Set 8 mic seats first".into())) }
                let now = Date::now().as_millis();
                if self.state.storage().get::<Pk>("pk").await?.is_some_and(|p| now < p.ends) { return Err(Error::RustError("PK is already running".into())) }
                self.pk_start("", now + 305_000).await?;
            }
            "pkstop" => {
                if clubs::power(&me.crole) == 0 { return Err(Error::RustError("Only the room Owner, Deputy Owner or an admin can end the PK".into())) }
                if let Some(mut pk) = self.state.storage().get::<Pk>("pk").await? {
                    pk.ends = pk.ends.min(Date::now().as_millis());
                    self.state.storage().put("pk", &pk).await?;
                    self.send(pk.view(), None);
                    self.pk_flag(0).await;
                    if !pk.team { self.pk_tell(&pk.peer, &uuid_safe(&me.room), "stop", 0).await?; }
                }
            }
            "pk" | "pkaccept" => {
                if me.seat.is_none() { return Err(Error::RustError("Take a mic first".into())) }
                let now = Date::now().as_millis();
                if self.state.storage().get::<Pk>("pk").await?.is_some_and(|p| now < p.ends) { return Err(Error::RustError("PK is already running".into())) }
                let room = uuid_safe(&me.room);
                let (mut peer, mut accepted) = (String::new(), false);
                if m["t"] == "pkaccept" {
                    peer = self.state.storage().get::<String>("pkask").await?.unwrap_or_default();
                    accepted = true;
                } else {
                    let no: String = m["no"].as_str().unwrap_or("").chars().filter(|c| c.is_ascii_digit()).take(8).collect();
                    let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/pkfind?room={room}&no={no}")).await?;
                    let found = res.json::<Value>().await?["peer"].as_str().unwrap_or("").to_string();
                    if !no.is_empty() && found != room { self.pk_tell(&found, &room, "invite", 0).await?; return Ok(json!({ "wait": "Invite sent" })); }
                    if no.is_empty() { peer = found; accepted = !peer.is_empty(); }
                }
                if m["t"] == "pk" && peer.is_empty() {
                    // Nobody is waiting: invite the other live rooms.
                    directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/announce?room={room}&amount=0&kind=pk")).await?;
                }
                if !accepted || peer.is_empty() { return Ok(json!({ "wait": "Waiting for another room" })) }
                // 5 second countdown, then 4 minutes.
                let ends = now + 305_000;
                self.pk_start(&peer, ends).await?;
                self.pk_tell(&peer, &room, "start", ends).await?;
            }
            "pkend" => {
                if let Some(pk) = self.state.storage().get::<Pk>("pk").await? {
                    if !pk.team && Date::now().as_millis() >= pk.ends { self.pk_tell(&pk.peer, &uuid_safe(&me.room), "score", pk.mine).await?; }
                }
            }
            "grab" => {
                let Some(uid) = me.uid.clone() else { return Ok(json!({})) };
                let Some(mut bag) = self.state.storage().get::<Bag>("bag").await? else { return Ok(json!({})) };
                if bag.grabs.len() < 40 && !bag.grabs.iter().any(|g| g.0 == uid) {
                    bag.grabs.push((uid, me.seat.is_some(), Date::now().as_millis().saturating_sub(bag.at)));
                    self.state.storage().put("bag", &bag).await?;
                }
            }
            "balance" => {
                let Some(uid) = me.uid.clone() else { return Ok(json!({ "coins": 0 })) };
                let mut res = directory(&self.env)?.fetch_with_str(&format!("https://dir/internal/wallet?uid={uid}")).await?;
                let coins = res.json::<Value>().await?["coins"].as_u64().unwrap_or(0);
                return Ok(json!({ "coins": coins.saturating_add(person(ws).purse) }));
            }
            "state" => self.broadcast_state(None).await,
            _ => {}
        }
        Ok(json!({}))
    }
}

// only ids matter for the directory; strip characters that would break the URL
/// Ready-made rooms: number and country. 786 is the Official room, the rest are CS rooms.
const CLUBS: [(&str, &str); 15] = [("786", "Official"), ("100", "Global"), ("333", "Pakistan"), ("111", "India"), ("222", "Nepal"), ("444", "Bangladesh"), ("555", "Saudi Arabia"), ("666", "UAE"), ("777", "UK"), ("888", "USA"), ("999", "China"), ("121", "Turkey"), ("131", "Malaysia"), ("141", "Indonesia"), ("151", "Bhutan")];

fn uuid_safe(room: &str) -> String {
    room.chars().filter(|c| c.is_ascii_alphanumeric()).collect()
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Profile {
    username: String,
    gender: String,
    dob: String,
    country: String,
    bio: String,
    photo: Option<String>,
}

fn seat_limit(info: &Value) -> usize {
    // App rooms always have 10 mics; mic 3 is the host seat.
    info["seats"].as_u64().map_or(SEATS, |_| 10)
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct RoomInfo {
    no: String,
    country: String,
    background: u8,
    #[serde(default)]
    bg_until: u64,
    seats: u8,
    #[serde(default)]
    pk_until: u64,
    id: String,
    name: String,
    owner: String,
    count: f64,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Family {
    week: u64,
    month: u64,
    tag: String,
    exp: u64,
    people: Vec<family::Member>,
    requests: Vec<family::Member>,
    chat: Vec<family::Msg>,
    id: String,
    name: String,
    notice: String,
    owner: String,
    members: u32,
    weekly: u64,
    monthly: u64,
}

// REST API: profiles, photos and the public room list
#[durable_object]
pub struct Directory {
    env: Env,
    state: State,
}

impl Directory {
    async fn write<T: Serialize>(&self, key: String, value: &T) -> Result<()> {
        self.state.storage().put(&key, serde_json::to_string(value)?).await
    }

    async fn load<T: serde::de::DeserializeOwned>(&self, key: String) -> Option<T> {
        let text: String = self.state.storage().get(&key).await.ok().flatten()?;
        serde_json::from_str(&text).ok()
    }
}

#[derive(Serialize, Deserialize, Default)]
struct Inventory {
    owned: std::collections::HashMap<String, u64>,
    worn: String,
}

impl Directory {
    async fn inventory(&self, uid: &str) -> Inventory {
        self.load(format!("inv:{uid}")).await.unwrap_or_default()
    }

    // Rates are saved and fetched again after one hour. If the rate site is down the last ones are used.
    async fn rates(&self) -> (Value, u64) {
        let now = Date::now().as_millis();
        let (old, at) = self.load::<(Value, u64)>("rates".into()).await.unwrap_or_default();
        if now.saturating_sub(at) < 3_600_000 {
            return (old, at);
        }
        if let Ok(url) = Url::parse(RATES) {
            if let Ok(mut res) = Fetch::Url(url).send().await {
                if let Ok(data) = res.json::<Value>().await {
                    if data["result"] == "success" {
                        let fresh = (data["rates"].clone(), now);
                        self.write("rates".into(), &fresh).await.ok();
                        return fresh;
                    }
                }
            }
        }
        (old, at)
    }

    // A user's room gets its own 6 digit number once, and keeps it.
    async fn room_no(&self, uid: &str) -> String {
        if let Some(n) = self.load::<String>(format!("roomno:{uid}")).await { return n; }
        loop {
            let n = (100_000 + uuid::Uuid::new_v4().as_u128() % 900_000).to_string();
            if self.load::<String>(format!("roomnum:{n}")).await.is_some() { continue; }
            if self.write(format!("roomnum:{n}"), &uid).await.is_err() || self.write(format!("roomno:{uid}"), &n).await.is_err() { return String::new(); }
            return n;
        }
    }

    async fn photo(&self, uid: &str) -> Option<String> {
        match self.load::<Profile>(format!("user:{uid}")).await.and_then(|p| p.photo) {
            Some(p) => Some(p),
            None => self.load(format!("gphoto:{uid}")).await,
        }
    }

    // Uploads: a normal user once in 2 days, anyone with a role once a day.
    async fn upload_wait(&self, uid: &str, kind: &str) -> Option<String> {
        let last = self.load::<u64>(format!("upat:{kind}:{uid}")).await?;
        let staff = !self.role(uid).await.is_empty() || !self.base_rank(uid).await.is_empty();
        let next = last + if staff { 86_400_000 } else { 172_800_000 };
        let now = Date::now().as_millis();
        (now < next).then(|| format!("You can upload a new image in {} hours", (next - now + 3_599_999) / 3_600_000))
    }

    // Phones ask for an image again only when its number here changes.
    async fn image_changed(&self, id: &str) -> Result<()> {
        self.write(format!("imgv:{id}"), &Date::now().as_millis()).await
    }

    // The special account. Its e-mail only ever comes from a verified Google sign-in.
    pub(crate) async fn lion(&self, uid: &str) -> bool {
        self.load::<String>(format!("email:{uid}")).await.is_some_and(|e| e.eq_ignore_ascii_case("hanzlarajpoot@gmail.com"))
    }

    async fn similar_face(&self, uid: &str, code: u64) -> Result<Option<String>> {
        let saved = self.state.storage().list_with_options(ListOptions::new().prefix("facecode:")).await?;
        let mut best: Option<(u32, String)> = None;
        for key in saved.keys() {
            let key = key?.as_string().unwrap_or_default();
            let mut part = key.splitn(3, ':').skip(1);
            let (Some(c), Some(id)) = (part.next().and_then(|c| u64::from_str_radix(c, 16).ok()), part.next()) else { continue };
            let far = (c ^ code).count_ones();
            if far <= 12 && id != uid && best.as_ref().map_or(true, |b| far < b.0) { best = Some((far, id.to_string())); }
        }
        Ok(best.map(|b| b.1))
    }

    async fn approve_face(&self, who: &str) -> Result<()> {
        self.write(format!("verified:{who}"), &true).await?;
        if let Some(device) = self.load::<String>(format!("selfdev:{who}")).await { self.write(format!("facedev:{device}"), &who).await?; }
        if let Some(code) = self.load::<u64>(format!("selfcode:{who}")).await { self.write(format!("facecode:{code:016x}:{who}"), &code).await?; }
        if let Some(image) = self.load::<String>(format!("selfie:{who}")).await { self.write(format!("faceimg:{who}"), &image).await?; }
        Ok(())
    }

    async fn coins(&self, uid: &str) -> u64 {
        if self.lion(uid).await { return 999_999_999_999; }
        let have: u64 = self.load(format!("coins2:{uid}")).await.unwrap_or(START_COINS);
        if roles::endless(&self.role(uid).await) && self.load::<bool>(format!("seeded:{uid}")).await != Some(true) { return have.max(STAFF_SEED); }
        have
    }

    async fn set_coins(&self, uid: &str, left: u64) -> Result<()> {
        if self.lion(uid).await { return Ok(()); }
        if roles::endless(&self.role(uid).await) { self.write(format!("seeded:{uid}"), &true).await?; }
        self.write(format!("coins2:{uid}"), &left).await
    }

    // Coins for selling are kept apart from the wallet used for gifts.
    async fn stock(&self, uid: &str) -> u64 {
        let role = self.role(uid).await;
        if roles::endless(&role) { return roles::ENDLESS; }
        if role != roles::SELLER { return 0; }
        if let Some(n) = self.load::<u64>(format!("stock:{uid}")).await { return n; }
        let old = self.coins(uid).await; // balances from before the two wallets
        if self.write(format!("stock:{uid}"), &old).await.is_err() || self.set_coins(uid, 0).await.is_err() { return 0; }
        old
    }

    async fn app_cs(&self, uid: &str) -> bool {
        self.load::<u64>(format!("csuntil:{uid}")).await.unwrap_or(0) > Date::now().as_millis()
    }

    async fn club(&self, room: &str) -> Value {
        let total: u64 = self.load(format!("clubxp:{room}")).await.unwrap_or(0);
        let level = clubs::level(total);
        json!({ "t": "club", "total": total, "level": level, "base": clubs::need(level), "next": clubs::need((level + 1).min(clubs::MAX_LEVEL)) })
    }

    async fn crole(&self, room: &str, uid: &str) -> String {
        if uid == room || self.owner(uid).await { return "owner".into(); } // the app Owner owns every room
        let roles_: std::collections::BTreeMap<String, String> = self.load(format!("clubroles:{room}")).await.unwrap_or_default();
        roles_.get(uid).cloned().unwrap_or_default()
    }

    // Every gift: club XP, 50% to the club's Owner, and 10x back to staff.
    async fn gifted(&self, uid: &str, room: &str, amount: u64) -> Result<Value> {
        if roles::endless(&self.role(uid).await) || self.app_cs(uid).await {
            let coins = self.coins(uid).await;
            self.set_coins(uid, coins.saturating_add(amount.saturating_mul(10)).min(roles::ENDLESS)).await?;
        }
        let spent: u64 = self.load(format!("spent:{uid}")).await.unwrap_or(0);
        self.write(format!("spent:{uid}"), &spent.saturating_add(amount)).await?; // wealth
        let total: u64 = self.load(format!("clubxp:{room}")).await.unwrap_or(0);
        self.write(format!("clubxp:{room}"), &total.saturating_add(amount)).await?;
        let today = Date::now().as_millis() / 86_400_000;
        let (day, sum): (u64, u64) = self.load(format!("daygift:{room}")).await.unwrap_or((0, 0));
        self.write(format!("daygift:{room}"), &(today, if day == today { sum.saturating_add(amount) } else { amount })).await?;
        let key = format!("gifters:{room}");
        let mut gifters: std::collections::BTreeMap<String, u64> = self.load(key.clone()).await.unwrap_or_default();
        let mine = gifters.entry(uid.to_string()).or_insert(0);
        *mine = mine.saturating_add(amount);
        if gifters.len() > 200 {
            if let Some(low) = gifters.iter().filter(|g| g.0 != uid).min_by_key(|g| *g.1).map(|g| g.0.clone()) { gifters.remove(&low); }
        }
        self.write(key, &gifters).await?;
        if self.load::<Profile>(format!("user:{room}")).await.is_some() {
            let coins = self.coins(room).await;
            self.set_coins(room, coins.saturating_add(amount / 2).min(roles::ENDLESS)).await?;
        }
        Ok(self.club(room).await)
    }

    // The VIP system will write "svip:{uid}" (1-3); those frames then unlock by themselves.
    async fn svip(&self, uid: &str) -> u64 {
        self.load(format!("svip:{uid}")).await.unwrap_or(0)
    }

    // Badge frames the user holds now: given ones, plus what their role brings.
    async fn badges(&self, uid: &str) -> Vec<String> {
        let mut list: Vec<String> = self.load(format!("badge:{uid}")).await.unwrap_or_default();
        let role = self.role(uid).await;
        if self.owner(uid).await { list.push("owner".into()); list.push("ownerframe".into()); }
        if role == roles::OFFICIAL { list.push("official".into()); }
        if self.app_cs(uid).await && !list.iter().any(|b| b == "cs") { list.push("cs".into()); }
        if role == roles::SELLER || role == roles::OFFICIAL_SELLER { list.push("coinseller".into()); }
        if self.load::<u64>(format!("viptill:{uid}")).await.unwrap_or(0) > Date::now().as_millis() { list.push("vip1".into()); }
        list
    }

    // Decides the colour of the user's name.
    // Public ID such as PAK001: given once, never changes. Each prefix has its own count.
    async fn code(&self, uid: &str, country: &str) -> String {
        if let Some(c) = self.load::<String>(format!("code:{uid}")).await { return c; }
        let p: String = country.chars().filter(|c| c.is_ascii_alphabetic()).take(3).collect::<String>().to_ascii_uppercase();
        if p.len() < 2 { return String::new(); }
        let n = self.load::<u32>(format!("idseq:{p}")).await.unwrap_or(0) + 1;
        let code = format!("{p}{n:03}");
        if self.write(format!("idseq:{p}"), &n).await.is_err()
            || self.write(format!("idowner:{}", code.to_lowercase()), &uid).await.is_err()
            || self.write(format!("code:{uid}"), &code).await.is_err() { return String::new(); }
        code
    }

    async fn image_list(&self) -> Result<Value> {
            let map = self.state.storage().list_with_options(ListOptions::new().prefix("imgv:")).await?;
            let mut list = serde_json::Map::new();
            for key in map.keys() {
                if let Some(k) = key?.as_string() {
                    if let Some(at) = self.load::<u64>(k.clone()).await { list.insert(k.trim_start_matches("imgv:").into(), at.into()); }
                }
            }
        Ok(Value::Object(list))
    }

    async fn locked(&self, room: &str) -> Option<String> {
        if room.len() != 24 { return None; } // Official and CS rooms can never be locked
        self.load::<String>(format!("lock:{room}")).await.filter(|c| !c.is_empty())
    }

    // The room's own Owner, Deputy and Admins. The app Owner gets no free pass here.
    async fn staff(&self, room: &str, uid: &str) -> String {
        if uid == room { return "owner".into(); }
        let list: std::collections::BTreeMap<String, String> = self.load(format!("clubroles:{room}")).await.unwrap_or_default();
        list.get(uid).cloned().unwrap_or_default()
    }

    async fn access(&self, room: &str, uid: &str, code: &str) -> Result<Value> {
        let Some(secret) = self.locked(room).await else { return Ok(json!({ "ok": true })) };
        if !uid.is_empty() && matches!(self.staff(room, uid).await.as_str(), "owner" | "deputy") { return Ok(json!({ "ok": true })) }
        // Five wrong tries block this user for 10 minutes.
        let key = format!("tries:{room}:{uid}");
        let (mut count, since): (u32, u64) = self.load(key.clone()).await.unwrap_or((0, 0));
        let now = Date::now().as_millis();
        if now > since + 600_000 { count = 0; }
        if count >= 5 { return Ok(json!({ "ok": false, "blocked": true })) }
        if !uid.is_empty() && code == secret { return Ok(json!({ "ok": true })) }
        if !code.is_empty() { self.write(key, &(count + 1, now)).await?; }
        Ok(json!({ "ok": false }))
    }

    async fn room_list(&self, all: bool) -> Result<Value> {
            // One-time clean start requested by the owner: removes every user club. Official and CS clubs stay.
            if self.load::<bool>("wiped:v1".to_string()).await != Some(true) {
                for prefix in ["room:", "clubroles:", "clubxp:", "gifters:"] {
                    let old = self.state.storage().list_with_options(ListOptions::new().prefix(prefix)).await?;
                    for key in old.keys() {
                        if let Some(k) = key?.as_string() {
                            if !CLUBS.iter().any(|c| k == format!("{prefix}{}", c.0)) { self.state.storage().delete(&k).await?; }
                        }
                    }
                }
                self.write("wiped:v1".to_string(), &true).await?;
            }
            let map = self.state.storage().list_with_options(ListOptions::new().prefix("room:")).await?;
            let mut rooms = Vec::new();
            for key in map.keys() {
                if let Some(k) = key?.as_string() {
                    if let Some(mut room) = self.load::<RoomInfo>(k).await {
                        if room.id.len() > 3 && room.no.is_empty() {
                            room.no = self.room_no(&room.id).await;
                            self.write(format!("room:{}", room.id), &room).await?;
                        }
                        let locked = self.locked(&room.id).await.is_some();
                        if locked && !all { continue; }
                        let (day, total): (u64, u64) = self.load(format!("daygift:{}", room.id)).await.unwrap_or((0, 0));
                        let count = room.count;
                        let mut item = json!(room);
                        item["locked"] = json!(locked);
                        item["gifts"] = json!(if day == Date::now().as_millis() / 86_400_000 { total } else { 0 });
                        rooms.push((count, item));
                    }
                }
            }
            rooms.sort_by(|a, b| b.0.total_cmp(&a.0));
            rooms.truncate(100);
        Ok(json!(rooms.into_iter().map(|r| r.1).collect::<Vec<Value>>()))
    }

    async fn me_view(&self, uid: &str, ip: String) -> Result<Value> {
            let p = self.load::<Profile>(format!("user:{uid}")).await.unwrap_or_default();
            let code = self.code(uid, &p.country).await;
            let ip = ip;
            Ok(json!({ "code": code, "ip": ip, "email": self.load::<String>(format!("email:{uid}")).await, "rank": self.rank(uid).await, "uid": uid, "username": p.username, "gender": p.gender, "account": self.load::<bool>(format!("linked:{uid}")).await.is_some(), "dob": p.dob, "country": p.country, "bio": p.bio, "family": self.family_home(uid).await.map(|f| if f.tag.is_empty() { f.name } else { f.tag }) }))
    }

    async fn owner(&self, uid: &str) -> bool {
        self.load::<String>(format!("email:{uid}")).await.is_some_and(|e| e.eq_ignore_ascii_case(data::OWNER))
    }

    async fn rank(&self, uid: &str) -> &'static str {
        if self.lion(uid).await { return if self.load::<bool>(format!("verified:{uid}")).await == Some(true) { "lion:v" } else { "lion" }; }
        let base = self.base_rank(uid).await;
        if self.load::<bool>(format!("verified:{uid}")).await != Some(true) { return base; }
        match base { "" => "verified", "vip" => "vip:v", "svip" => "svip:v", other => other }
    }

    async fn base_rank(&self, uid: &str) -> &'static str {
        if self.owner(uid).await { return "owner"; }
        if self.role(uid).await == roles::OFFICIAL { return "official"; }
        let badges = self.badges(uid).await;
        let has = |x: &str| badges.iter().any(|b| b == x);
        for r in ["cs", "manager", "bdadmin", "agency", "host"] { if has(r) { return r; } }
        if self.svip(uid).await > 0 { "svip" } else if badges.iter().any(|b| b.starts_with("vip")) { "vip" } else { "" }
    }

    async fn has_frame(&self, uid: &str, inv: &Inventory, id: &str) -> bool {
        store::owns(id, inv.owned.get(id).copied(), self.svip(uid).await, Date::now().as_millis())
            || self.badges(uid).await.iter().any(|b| b == id)
    }

    async fn store_view(&self, uid: &str) -> Result<Response> {
        let mut inv = self.inventory(uid).await;
        let (svip, now) = (self.svip(uid).await, Date::now().as_millis());
        inv.owned.retain(|id, until| store::owns(id, Some(*until), svip, now));
        for id in ["svip1", "svip2", "svip3"] {
            if store::owns(id, None, svip, now) { inv.owned.insert(id.into(), 0); }
        }
        for id in self.badges(uid).await { inv.owned.insert(id, 0); }
        let worn = if inv.owned.contains_key(&inv.worn) { inv.worn } else { String::new() };
        let coins = self.coins(uid).await;
        Response::from_json(&json!({ "coins": coins, "owned": inv.owned, "worn": worn }))
    }
}

impl DurableObject for Directory {
    fn new(state: State, env: Env) -> Self {
        Self { state, env }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let url = req.url()?;
        let path = url.path().to_string();
        let method = req.method();
        if path == "/internal/user" {
            let uid = query(&url, "uid").unwrap_or_default();
            let name = self.load::<Profile>(format!("user:{uid}")).await.map(|p| p.username);
            let tag = self.family_home(&uid).await.map(|f| f.tag).unwrap_or_default();
            let room = query(&url, "room").unwrap_or_default();
            let crole = self.crole(&room, &uid).await;
            // Host seat: in a user's room only its own Owner and Deputy; ready-made rooms have no user owner.
            let staff = if room.len() == 24 { self.staff(&room, &uid).await } else { crole.clone() };
            return Response::from_json(&json!({ "crole": crole, "staff": staff, "username": name, "tag": tag, "rank": self.rank(&uid).await }));
        }
        if path == "/internal/access" {
            let get = |k: &str| query(&url, k).unwrap_or_default();
            return Response::from_json(&self.access(&get("room"), &get("uid"), &get("code")).await?);
        }
        if path == "/internal/club" {
            return Response::from_json(&self.club(&query(&url, "room").unwrap_or_default()).await);
        }
        if path == "/internal/gifted" {
            let get = |k: &str| query(&url, k).unwrap_or_default();
            let key = format!("received:{}", get("to"));
            let before: u64 = self.load(key.clone()).await.unwrap_or(0);
            self.write(key, &before.saturating_add(get("amount").parse().unwrap_or(0))).await?;
            return Response::from_json(&self.gifted(&get("uid"), &get("room"), get("amount").parse().unwrap_or(0)).await?);
        }
        if path == "/internal/wallet" {
            return Response::from_json(&json!({ "coins": self.coins(&query(&url, "uid").unwrap_or_default()).await }));
        }
        if path == "/internal/gift" {
            let uid = query(&url, "uid").unwrap_or_default();
            let num = |k: &str| query(&url, k).and_then(|p| p.parse::<u64>().ok()).unwrap_or(u64::MAX);
            let (coins, need) = (self.coins(&uid).await, num("price"));
            let got = coins.min(num("want").max(need));
            if got < need { return fail("Not enough Ruby", 400) }
            self.set_coins(&uid, coins - got).await?;
            return Response::from_json(&json!({ "got": got }));
        }
        if path == "/internal/pkfind" {
            let room = query(&url, "room").unwrap_or_default();
            let no = query(&url, "no").unwrap_or_default();
            let now = Date::now().as_millis();
            let peer = if !no.is_empty() {
                self.load::<String>(format!("roomnum:{no}")).await.unwrap_or(no)
            } else {
                match self.load::<(String, u64)>("pkwait".into()).await {
                    Some((other, at)) if other != room && !other.is_empty() && now < at + 60_000 => { self.write("pkwait".into(), &(String::new(), 0u64)).await?; other }
                    _ => { self.write("pkwait".into(), &(room.clone(), now)).await?; String::new() }
                }
            };
            return Response::from_json(&json!({ "peer": peer }));
        }
        if path == "/internal/refund" {
            let uid = query(&url, "uid").unwrap_or_default();
            let amount = query(&url, "amount").and_then(|p| p.parse::<u64>().ok()).unwrap_or(0);
            let coins = self.coins(&uid).await;
            self.set_coins(&uid, coins.saturating_add(amount)).await?;
            return Response::ok("");
        }
        if path == "/internal/announce" {
            let from = query(&url, "room").unwrap_or_default();
            let amount = query(&url, "amount").unwrap_or_default();
            let kind = query(&url, "kind").unwrap_or_default();
            let ids: Vec<String> = self.room_list(false).await?.as_array().map(|l| l.iter().filter(|r| r["count"].as_f64().unwrap_or(0.0) > 0.0).filter_map(|r| r["id"].as_str().map(String::from)).filter(|id| *id != from).take(40).collect()).unwrap_or_default();
            for id in ids {
                let stub = self.env.durable_object("ROOM")?.id_from_name(&id)?.get_stub()?;
                stub.fetch_with_str(&format!("https://room/announce?room={from}&amount={amount}&kind={kind}")).await.ok();
            }
            return Response::ok("");
        }
        if path == "/internal/mic" {
            let key = format!("mic:{}:{}", query(&url, "uid").unwrap_or_default(), family::today());
            let add: u64 = query(&url, "ms").and_then(|n| n.parse().ok()).unwrap_or(0);
            let total = self.load::<u64>(key.clone()).await.unwrap_or(0) + add;
            self.write(key, &total).await?;
            return Response::from_json(&total);
        }
        if path == "/internal/pkflag" {
            let key = format!("room:{}", query(&url, "room").unwrap_or_default());
            if let Some(mut room) = self.load::<RoomInfo>(key.clone()).await {
                room.pk_until = query(&url, "until").and_then(|n| n.parse().ok()).unwrap_or(0);
                self.write(key, &room).await?;
            }
            return Response::ok("");
        }
        if path == "/internal/count" {
            let key = format!("room:{}", query(&url, "room").unwrap_or_default());
            let mut found = None;
            let mut stored = self.load::<RoomInfo>(key.clone()).await;
            if let Some(&(id, country)) = CLUBS.iter().find(|c| key == format!("room:{}", c.0)) {
                // Fixed name and background: theme t8 for Official, t11 for every CS room.
                let official = id == "786";
                let mut room = stored.unwrap_or_default();
                room.id = id.into();
                room.name = if official { "Zeb Voice Official".into() } else { format!("{country} Customer Support") };
                room.owner = if official { "Official".into() } else { "CS".into() };
                room.country = if official { "Pakistan".into() } else { country.into() };
                let design = if room.background >= 100 { room.background } else if official { 11 } else { 14 };
                (room.seats, room.background, room.bg_until) = (8, design, 0);
                stored = Some(room);
            }
            if let Some(mut room) = stored {
                if room.seats == 0 {
                    room.seats = 8;
                }
                if room.id.len() > 3 && room.no.is_empty() { room.no = self.room_no(&room.id).await; }
                room.count = query(&url, "n").and_then(|n| n.parse().ok()).unwrap_or(0.0);
                self.write(key, &room).await?;
                found = Some(room);
            }
            return Response::from_json(&found);
        }
        if let Some(uid) = path.strip_prefix("/api/avatar/") {
            let photo = self.photo(uid).await;
            let Some(bytes) = photo.and_then(|p| STANDARD.decode(p).ok()) else { return Response::error("No photo", 404) };
            let res = Response::from_bytes(bytes)?;
            res.headers().clone().set("Content-Type", "image/jpeg")?;
            return Ok(res);
        }
        if let Some(id) = path.strip_prefix("/api/back/") {
            let back = self.load::<String>(format!("back:{id}")).await;
            let Some(bytes) = back.and_then(|c| STANDARD.decode(c).ok()) else { return Response::error("No image", 404) };
            let res = Response::from_bytes(bytes)?;
            res.headers().clone().set("Content-Type", "image/jpeg")?;
            return Ok(res);
        }
        if let Some(id) = path.strip_prefix("/api/cover/") {
            let cover = match self.load::<String>(format!("cover:{id}")).await {
                Some(c) => Some(c),
                None => self.photo(id).await,
            };
            let Some(bytes) = cover.and_then(|c| STANDARD.decode(c).ok()) else { return Response::error("No image", 404) };
            let res = Response::from_bytes(bytes)?;
            res.headers().clone().set("Content-Type", "image/jpeg")?;
            return Ok(res);
        }
        if let Some(id) = path.strip_prefix("/api/family-cover/") {
            let cover = self.load::<String>(format!("familycover:{id}")).await;
            let Some(bytes) = cover.and_then(|c| STANDARD.decode(c).ok()) else { return Response::error("No image", 404) };
            let res = Response::from_bytes(bytes)?;
            res.headers().clone().set("Content-Type", "image/jpeg")?;
            return Ok(res);
        }
        if path == "/api/worn" && method == Method::Get {
            let mut worn = serde_json::Map::new();
            for id in query(&url, "u").unwrap_or_default().split(',').take(MAX_PEOPLE) {
                let inv = self.inventory(id).await;
                if !inv.worn.is_empty() && self.has_frame(id, &inv, &inv.worn).await {
                    worn.insert(id.into(), inv.worn.into());
                }
            }
            return Response::from_json(&worn);
        }
        if path == "/api/login" && method == Method::Post {
            let body: Value = req.json().await?;
            return self.login(body).await;
        }
        if path == "/api/register" && method == Method::Post {
            return Response::from_json(&json!({ "token": uuid::Uuid::new_v4().to_string() }));
        }
        if path == "/api/images" && method == Method::Get { return Response::from_json(&self.image_list().await?); }
        if path == "/api/rooms" && method == Method::Get {
            // The app Owner and Officials also see locked rooms (they still need the password).
            let viewer = req.headers().get("Authorization")?.and_then(|h| h.strip_prefix("Bearer ").map(uid_of));
            let all = match viewer { Some(u) => self.owner(&u).await || self.rank(&u).await == "official", None => false };
            return Response::from_json(&self.room_list(all).await?);
        }
        if path == "/api/clubs" && method == Method::Get {
            // A CS room is open once someone from that country has the CS role.
            let map = self.state.storage().list_with_options(ListOptions::new().prefix("staff:cs:")).await?;
            let mut open = vec!["Official".to_string()];
            for key in map.keys() {
                if let Some(k) = key?.as_string() {
                    let id = k.trim_start_matches("staff:cs:").to_string();
                    if let Some(p) = self.load::<Profile>(format!("user:{id}")).await { open.push(p.country); }
                }
            }
            for (_, country) in CLUBS {
                open.push(country.into()); // CS rooms are never locked
            }
            let mut clubs = Vec::new();
            for (id, country) in CLUBS {
                let count = self.load::<RoomInfo>(format!("room:{id}")).await.map_or(0.0, |r| r.count);
                clubs.push(json!({ "id": id, "country": country, "active": open.iter().any(|c| c == country), "count": count }));
            }
            return Response::from_json(&clubs);
        }
        let Some(token) = req.headers().get("Authorization")?.and_then(|h| h.strip_prefix("Bearer ").map(String::from)) else {
            return fail("Not allowed", 401);
        };
        if token.is_empty() {
            return fail("Not allowed", 401);
        }
        let uid = uid_of(&token);
        if self.load::<u64>(format!("faceban:{uid}")).await.is_some_and(|until| until > Date::now().as_millis()) {
            return fail("Aap ki ID 4 ghante ke liye ban hai", 403);
        }
        let old = self.load::<Profile>(format!("user:{uid}")).await;
        if path == "/api/families" && method == Method::Get {
            let map = self.state.storage().list_with_options(ListOptions::new().prefix("family:")).await?;
            let mut list = Vec::new();
            let mut applied = Vec::new();
            for key in map.keys() {
                if let Some(k) = key?.as_string() {
                    if let Some(mut family) = self.load::<Family>(k).await {
                        if family.requests.iter().any(|r| r.uid == uid) { applied.push(family.id.clone()); }
                        family::roll(&mut family);
                        family.requests.clear();
                        family.chat.clear();
                        family.people.clear();
                        list.push(family);
                    }
                }
            }
            list.sort_by(|a, b| b.weekly.cmp(&a.weekly));
            let mine = self.load::<String>(format!("myfamily:{uid}")).await;
            let coins = self.coins(&uid).await;
            return Response::from_json(&json!({ "list": list, "mine": mine, "coins": coins, "cost": FAMILY_COST, "applied": applied, "home": self.family_home(&uid).await }));
        }
        let body: Value = req.json().await.unwrap_or_default();
        let field = |k: &str, n: usize| cut(body[k].as_str().unwrap_or(""), n);
        if path.starts_with("/api/data") {
            return self.data(&uid, &path, &body).await;
        }
        if path.starts_with("/api/recharge") {
            // Cloudflare works out the country from the user's IP address.
            let country = req.headers().get("CF-IPCountry")?.unwrap_or_default();
            let currency = recharge::currency(&country);
            // Name and WhatsApp only: the CNIC never leaves the Data Center.
            let sellers: Vec<Value> = self.sellers().await?.iter().map(|s| json!({ "name": s.name, "whatsapp": s.whatsapp, "official": s.role == roles::OFFICIAL_SELLER })).collect();
            let key = format!("history:{uid}");
            let mut history = self.load::<Vec<Value>>(key.clone()).await.unwrap_or_default();
            if path == "/api/recharge/request" && method == Method::Post {
                let Some(pack) = recharge::PACKS.iter().find(|p| Some(p.0) == body["usd"].as_u64()) else { return fail("Choose a pack", 400) };
                history.insert(0, json!({ "at": Date::now().as_millis(), "usd": pack.0, "coins": pack.1 + pack.2, "seller": field("seller", 30) }));
                history.truncate(30);
                self.write(key, &history).await?;
                return Response::from_json(&history);
            }
            let (rates, updated) = self.rates().await;
            // If no rate is known we show dollars rather than a wrong local price.
            let (currency, rate) = match rates[currency].as_f64() { Some(r) => (currency, r), None => ("USD", 1.0) };
            let packs: Vec<Value> = recharge::PACKS.iter().map(|p| json!({ "usd": p.0, "coins": p.1, "bonus": p.2 })).collect();
            return Response::from_json(&json!({ "uid": uid, "country": country, "currency": currency, "rate": rate, "updated": updated, "packs": packs, "sellers": sellers, "history": history, "coins": self.coins(&uid).await, "received": self.log(&uid).await }));
        }
        if path == "/api/store" && method == Method::Get {
            return self.store_view(&uid).await;
        }
        if path == "/api/store/buy" && method == Method::Post {
            let (id, plan) = (field("id", 20), field("plan", 4));
            let mut inv = self.inventory(&uid).await;
            let coins = self.coins(&uid).await;
            let now = Date::now().as_millis();
            return match store::buy(coins, inv.owned.get(&id).copied(), &id, &plan, now) {
                Err(e) => fail(e, 400),
                Ok((left, until)) => {
                    inv.owned.insert(id.clone(), until);
                    if store::theme(&id).is_none() { inv.worn = id; }
                    self.write(format!("inv:{uid}"), &inv).await?;
                    self.set_coins(&uid, left).await?;
                    self.store_view(&uid).await
                }
            };
        }
        if path == "/api/store/use" && method == Method::Post {
            let id = field("id", 20); // empty = take the frame off
            let mut inv = self.inventory(&uid).await;
            if !id.is_empty() && !self.has_frame(&uid, &inv, &id).await {
                return fail("You do not have this frame", 403);
            }
            inv.worn = id;
            self.write(format!("inv:{uid}"), &inv).await?;
            return self.store_view(&uid).await;
        }
        if path == "/api/games" && method == Method::Get {
            let spent: u64 = self.load(format!("spent:{uid}")).await.unwrap_or(0);
            let eligible = games::exempt(&self.role(&uid).await) || self.app_cs(&uid).await || spent >= games::NEED_SPENT;
            let week = games::week(Date::now().as_millis());
            let t = |g: &str| games::table(g, week);
            return Response::from_json(&json!({ "eligible": eligible, "need": games::NEED_TEXT, "coins": self.coins(&uid).await, "week": week + 1, "odds": { "spin": t("spin"), "slots": t("slots"), "candy": t("candy") } }));
        }
        // The server draws the result and moves the coins; the app only animates it.
        if path == "/api/games/play" && method == Method::Post {
            let role = self.role(&uid).await;
            let spent: u64 = self.load(format!("spent:{uid}")).await.unwrap_or(0);
            if !games::exempt(&role) && !self.app_cs(&uid).await && spent < games::NEED_SPENT { return fail(games::NEED_TEXT, 403); }
            let game = field("game", 8);
            let bet = body["bet"].as_u64().unwrap_or(0);
            if !(games::MIN_BET..=games::MAX_BET).contains(&bet) { return fail("Choose a bet from 100 to 100,000", 400); }
            let week = games::week(Date::now().as_millis());
            let Some(table) = games::table(&game, week) else { return fail("Unknown game", 400) };
            let multiplier = loop {
                if let Some(m) = games::draw(&table, uuid::Uuid::new_v4().as_u128() as u32) { break m; }
            };
            let Some(left) = self.coins(&uid).await.checked_sub(bet) else { return fail("Not enough Ruby", 400) };
            let win = bet * multiplier;
            let coins = left.saturating_add(win).min(roles::ENDLESS);
            self.set_coins(&uid, coins).await?;
            return Response::from_json(&json!({ "multiplier": multiplier, "win": win, "coins": coins, "week": week + 1, "odds": table }));
        }
        // One request gives the app everything it needs when it opens.
        if (path == "/api/me" || path == "/api/boot") && method == Method::Get {
            let ip = req.headers().get("CF-IPCountry")?.unwrap_or_default();
            let me = self.me_view(&uid, ip).await?;
            if path == "/api/me" { return Response::from_json(&me); }
            let worn = self.inventory(&uid).await.worn;
            return Response::from_json(&json!({ "me": me, "rooms": self.room_list(self.owner(&uid).await || self.rank(&uid).await == "official").await?, "images": self.image_list().await?, "worn": worn }));
        }
        if let Some(who) = path.strip_prefix("/api/profile/") {
            let p = self.load::<Profile>(format!("user:{who}")).await.unwrap_or_default();
            let code = self.code(who, &p.country).await;
            let family = self.family_home(who).await.map(|f| f.name);
            let room = req.url()?.query_pairs().find(|q| q.0 == "room").map(|q| q.1.into_owned()).unwrap_or_default();
            let crole = self.crole(&room, who).await;
            let following = self.load::<bool>(format!("follow:{uid}:{who}")).await == Some(true);
            let followers: u64 = self.load(format!("followers:{who}")).await.unwrap_or(0);
            let follows: u64 = self.load(format!("follows:{who}")).await.unwrap_or(0);
            let received: u64 = self.load(format!("received:{who}")).await.unwrap_or(0);
            let contributed: u64 = self.load(format!("spent:{who}")).await.unwrap_or(0);
            return Response::from_json(&json!({ "follows": follows, "received": received, "contributed": contributed, "crole": crole, "following": following, "followers": followers, "username": p.username, "code": code, "country": p.country, "gender": p.gender, "bio": p.bio, "family": family, "rank": self.rank(who).await, "medals": self.badges(who).await }));
        }
        // The club's Owner appoints admins and the Deputy Owner.
        if path == "/api/club/top" && method == Method::Post {
            let gifters: std::collections::BTreeMap<String, u64> = self.load(format!("gifters:{}", field("room", 24))).await.unwrap_or_default();
            let mut sorted: Vec<_> = gifters.into_iter().collect();
            sorted.sort_by(|a, b| b.1.cmp(&a.1));
            let mut list = Vec::new();
            for (who, total) in sorted.into_iter().take(20) {
                let name = self.load::<Profile>(format!("user:{who}")).await.map(|p| p.username).unwrap_or_default();
                list.push(json!({ "uid": who, "name": name, "rank": self.rank(&who).await, "total": total }));
            }
            return Response::from_json(&list);
        }
        // Anyone can report a user; only the Owner and Officials can read the reports.
        if path == "/api/report" && method == Method::Post {
            let (who, reason) = (field("uid", 24), field("reason", 40));
            if who == uid || reason.is_empty() { return fail("Choose another user", 400); }
            let Some(p) = self.load::<Profile>(format!("user:{who}")).await else { return fail("User not found", 400) };
            let by = self.load::<Profile>(format!("user:{uid}")).await.map(|p| p.username).unwrap_or_default();
            let mut list: Vec<Value> = self.load("reports".into()).await.unwrap_or_default();
            list.retain(|r| !(r["uid"] == who.as_str() && r["from"] == uid.as_str()));
            list.insert(0, json!({ "at": Date::now().as_millis(), "uid": who, "name": p.username, "from": uid, "by": by, "reason": reason }));
            list.truncate(200);
            self.write("reports".into(), &list).await?;
            return Response::from_json(&json!({ "ok": true }));
        }
        if path == "/api/reports" {
            if !self.owner(&uid).await && self.rank(&uid).await != "official" { return fail("Only Officials can see reports", 403); }
            let mut list: Vec<Value> = self.load("reports".into()).await.unwrap_or_default();
            if method == Method::Post {
                list.retain(|r| !(r["uid"] == field("uid", 24).as_str() && r["from"] == field("from", 24).as_str()));
                self.write("reports".into(), &list).await?;
            }
            return Response::from_json(&list);
        }
        if path == "/api/follow" && method == Method::Post {
            let who = field("uid", 24);
            if who == uid || self.load::<Profile>(format!("user:{who}")).await.is_none() { return fail("Choose another user", 400); }
            let key = format!("follow:{uid}:{who}");
            let was = self.load::<bool>(key.clone()).await == Some(true);
            let count: u64 = self.load(format!("followers:{who}")).await.unwrap_or(0);
            let count = if was { count.saturating_sub(1) } else { count + 1 };
            self.write(format!("followers:{who}"), &count).await?;
            self.write(key, &!was).await?;
            let mine: u64 = self.load(format!("follows:{uid}")).await.unwrap_or(0);
            self.write(format!("follows:{uid}"), &if was { mine.saturating_sub(1) } else { mine + 1 }).await?;
            return Response::from_json(&json!({ "following": !was, "followers": count }));
        }
        if path == "/api/room/access" && method == Method::Post {
            return Response::from_json(&self.access(&field("id", 24), &uid, &field("code", 4)).await?);
        }
        if path == "/api/room/lock" && method == Method::Post {
            let (id, code) = (field("id", 24), field("code", 4));
            let allowed = id.len() == 24 && matches!(self.staff(&id, &uid).await.as_str(), "owner" | "deputy");
            if !allowed { return fail("Only the room Owner or Deputy Owner can lock this room", 403); }
            if !code.is_empty() && !(code.len() == 4 && code.bytes().all(|b| b.is_ascii_digit())) { return fail("Enter 4 digits", 400); }
            self.write(format!("lock:{id}"), &code).await?;
            return Response::from_json(&json!({ "locked": !code.is_empty() }));
        }
        if path == "/api/room/follow" && method == Method::Post {
            let id = field("id", 24);
            let key = format!("roomfollow:{uid}:{id}");
            let role = if id.len() == 24 { self.staff(&id, &uid).await } else { String::new() };
            if role == "owner" { return Response::from_json(&json!({ "on": false, "owner": true })); }
            let was = !role.is_empty() || self.load::<bool>(key.clone()).await == Some(true);
            if body["toggle"].as_bool() != Some(true) { return Response::from_json(&json!({ "on": was, "role": role })); }
            self.write(key, &!was).await?;
            if was && !role.is_empty() {
                let roles_key = format!("clubroles:{id}");
                let mut list: std::collections::BTreeMap<String, String> = self.load(roles_key.clone()).await.unwrap_or_default();
                list.remove(&uid);
                self.write(roles_key, &list).await?;
            }
            return Response::from_json(&json!({ "on": !was, "role": "" }));
        }
        if path == "/api/room/followed" && method == Method::Post {
            let prefix = format!("roomfollow:{uid}:");
            let map = self.state.storage().list_with_options(ListOptions::new().prefix(&prefix)).await?;
            let mut rooms = Vec::new();
            let mut ids = std::collections::BTreeSet::new();
            for key in map.keys() {
                let Some(k) = key?.as_string() else { continue };
                if self.load::<bool>(k.clone()).await == Some(true) { ids.insert(k[prefix.len()..].to_string()); }
            }
            // Rooms where I was made Admin or Deputy before follow existed.
            let all = self.state.storage().list_with_options(ListOptions::new().prefix("clubroles:")).await?;
            for key in all.keys() {
                let Some(k) = key?.as_string() else { continue };
                let id = k["clubroles:".len()..].to_string();
                if !self.staff(&id, &uid).await.is_empty() { ids.insert(id); }
            }
            for id in ids {
                if let Some(room) = self.load::<RoomInfo>(format!("room:{id}")).await {
                    let mut room = json!(room);
                    room["locked"] = json!(self.locked(&id).await.is_some());
                    rooms.push(room);
                }
            }
            return Response::from_json(&json!(rooms));
        }
        // The app Owner can open or close any country's CS room.
        if path == "/api/club/open" && method == Method::Post {
            if !self.owner(&uid).await { return fail("Only the owner can do this", 403); }
            let id = field("id", 3);
            let Some(&(_, country)) = CLUBS.iter().find(|c| c.0 == id) else { return fail("Unknown room", 400) };
            let on = body["on"].as_bool() == Some(true);
            self.write(format!("clubopen:{country}"), &on).await?;
            return Response::from_json(&json!({ "on": on }));
        }
        if path == "/api/club/role" && method == Method::Post {
            let (who, role) = (field("uid", 24), field("role", 8));
            // The room Owner works on his own room. A Deputy Owner may only add or remove admins.
            let mut room = field("room", 30);
            if room.is_empty() { room = uid.clone(); }
            let key = format!("clubroles:{room}");
            let mut roles_: std::collections::BTreeMap<String, String> = self.load(key.clone()).await.unwrap_or_default();
            if room != uid && !self.owner(&uid).await {
                let theirs = self.crole(&room, &who).await;
                if self.crole(&room, &uid).await != "deputy" || !(role == "admin" || role == "none") || theirs == "owner" || theirs == "deputy" {
                    return fail("You cannot change this role", 403);
                }
            }
            roles_.remove(&who);
            if role != "none" {
                if who == uid || self.load::<Profile>(format!("user:{who}")).await.is_none() { return fail("Choose another user", 400); }
                let level = clubs::level(self.load(format!("clubxp:{room}")).await.unwrap_or(0));
                let admins = roles_.values().filter(|r| *r == "admin").count();
                if let Err(e) = clubs::can_appoint(&role, level, admins, roles_.values().any(|r| r == "deputy")) { return fail(e, 400); }
                self.write(format!("roomfollow:{who}:{room}"), &true).await?;
                roles_.insert(who, role);
            }
            self.write(key, &roles_).await?;
            return Response::from_json(&json!({}));
        }
        if path == "/api/official" && method == Method::Post {
            if !self.owner(&uid).await { return fail("Only the owner can do this", 403); }
            let mut who = body["uid"].as_str().unwrap_or_default().trim().to_string();
            if let Some(id) = self.load::<String>(format!("idowner:{}", who.to_lowercase())).await { who = id; }
            if self.load::<Profile>(format!("user:{who}")).await.is_none() { return fail("No such user", 400); }
            self.write(format!("official:{who}"), &(body["remove"].as_bool() != Some(true))).await?;
            return Response::from_json(&json!({}));
        }
        if path == "/api/back" && method == Method::Post {
            let Some(image) = body["image"].as_str().filter(|i| i.len() <= 90_000) else { return fail("Picture is too big", 400) };
            if let Some(wait) = self.upload_wait(&uid, "cover").await { return fail(&wait, 429); }
            self.write(format!("back:{uid}"), &image).await?;
            self.write(format!("upat:cover:{uid}"), &Date::now().as_millis()).await?;
            self.image_changed(&uid).await?;
            return Response::from_json(&json!({}));
        }
        if path == "/api/invite" && method == Method::Get {
            let used = self.load::<String>(format!("invby:{uid}")).await.is_some();
            let invited: u64 = self.load(format!("invcount:{uid}")).await.unwrap_or(0);
            return Response::from_json(&json!({ "used": used, "invited": invited, "earned": invited * 1_000 }));
        }
        // Invite code = the inviter's public ID. One reward per account and per phone.
        if path == "/api/invite" && method == Method::Post {
            let text = |k: &str| body[k].as_str().unwrap_or_default().trim().to_lowercase();
            let (code, device) = (text("code"), text("device"));
            if self.load::<String>(format!("email:{uid}")).await.is_none() { return fail("Sign in with Google first", 401); }
            let Some(from) = self.load::<String>(format!("idowner:{code}")).await else { return fail("Wrong invitation code", 400) };
            if from == uid || device.is_empty() || device.len() > 80 { return fail("This code cannot be used", 400); }
            if self.load::<bool>(format!("invdev:{device}")).await.is_some() || self.load::<String>(format!("invby:{uid}")).await.is_some() { return fail("Invite already used on this phone or account", 409); }
            self.write(format!("invdev:{device}"), &true).await?;
            self.write(format!("invby:{uid}"), &from).await?;
            self.write(format!("viptill:{uid}"), &(Date::now().as_millis() + 7 * store::DAY)).await?;
            let coins = self.coins(&uid).await;
            self.set_coins(&uid, coins.saturating_add(30_000)).await?;
            // The inviter gets 1,000 coins for each friend.
            let count: u64 = self.load(format!("invcount:{from}")).await.unwrap_or(0);
            self.write(format!("invcount:{from}"), &(count + 1)).await?;
            let theirs = self.coins(&from).await;
            self.set_coins(&from, theirs.saturating_add(1_000).min(roles::ENDLESS)).await?;
            return Response::from_json(&json!({}));
        }
        if path == "/api/selfie" && method == Method::Post {
            if self.load::<String>(format!("email:{uid}")).await.is_none() { return fail("Sign in with Google first", 401); }
            let image = body["image"].as_str().unwrap_or_default();
            if image.len() < 100 || image.len() > 90_000 { return fail("Take the selfie again", 400); }
            let hash: String = Sha256::digest(image.as_bytes()).iter().map(|b| format!("{b:02x}")).collect();
            if self.load::<String>(format!("selfhash:{hash}")).await.is_some_and(|o| o != uid) { return fail("This picture is already used", 409); }
            if self.load::<bool>(format!("verified:{uid}")).await == Some(true) { return Response::from_json(&json!({ "verified": true })); }
            let email = self.load::<String>(format!("email:{uid}")).await.unwrap_or_default();
            if self.load::<(String, String, String)>(format!("acct:p:{email}")).await.is_none() { return fail("Pehle Settings mein password set karein", 400); }
            let device = cut(body["device"].as_str().unwrap_or(""), 64);
            if device.is_empty() { return fail("Is phone ki pehchan nahi ho saki", 400); }
            // One verified face per phone, whichever account tries again.
            if self.load::<String>(format!("facedev:{device}")).await.is_some_and(|o| o != uid) {
                self.write(format!("faceban:{uid}"), &(Date::now().as_millis() + 4 * 3_600_000)).await?;
                return fail("Warning: is phone se verification ho chuki hai. Aap ki ID 4 ghante ke liye ban hai", 403);
            }
            let Some(code) = face_code(image) else { return fail("Selfie dobara lein", 400) };
            self.write(format!("selfdev:{uid}"), &device).await?;
            self.write(format!("selfcode:{uid}"), &code).await?;
            self.write(format!("selfhash:{hash}"), &uid).await?;
            self.write(format!("selfie:{uid}"), &image).await?;
            // Nothing suspicious: verified at once. A look-alike picture waits for the Owner or an Official.
            if self.similar_face(&uid, code).await?.is_none() {
                self.approve_face(&uid).await?;
                self.state.storage().delete(&format!("selfie:{uid}")).await?;
                return Response::from_json(&json!({ "verified": true }));
            }
            return Response::from_json(&json!({}));
        }
        if path.starts_with("/api/selfies") {
            if self.role(&uid).await != roles::OFFICIAL && !self.owner(&uid).await { return fail("Only the Owner or an Official can check selfies", 403); }
            if method == Method::Post {
                let who = body["uid"].as_str().unwrap_or_default();
                if body["ok"].as_bool() == Some(true) {
                    self.approve_face(who).await?;
                }
                self.state.storage().delete(&format!("selfie:{who}")).await?;
            }
            let map = self.state.storage().list_with_options(ListOptions::new().prefix("selfie:").limit(1)).await?;
            let mut next = Value::Null;
            for key in map.keys() {
                if let Some(k) = key?.as_string() {
                    let who = k.trim_start_matches("selfie:").to_string();
                    let name = self.load::<Profile>(format!("user:{who}")).await.map(|p| p.username);
                    // The closest picture code among faces already approved, as a hint for the reviewer.
                    let code = self.load::<u64>(format!("selfcode:{who}")).await.unwrap_or(0);
                    let best = self.similar_face(&who, code).await?;
                    let similar = match &best { Some(id) => self.load::<String>(format!("faceimg:{id}")).await, None => None };
                    next = json!({ "uid": who, "name": name, "image": self.load::<String>(k).await, "photo": self.photo(&who).await, "similar": similar, "similarId": best });
                }
            }
            return Response::from_json(&json!({ "next": next }));
        }
        if path == "/api/password" && method == Method::Post {
            return self.set_password(&token, &body).await;
        }
        if path == "/api/me" && method == Method::Put {
            let photo = body["photo"].as_str().filter(|p| p.len() <= 90_000).map(String::from);
            let mut gender = field("gender", 6);
            if gender.is_empty() { gender = old.as_ref().map(|p| p.gender.clone()).unwrap_or_default(); }
            if photo.is_some() {
                if let Some(wait) = self.upload_wait(&uid, "photo").await { return fail(&wait, 429); }
            }
            let uploaded = photo.is_some();
            let (before, next) = (old.as_ref().map(|p| p.country.clone()).unwrap_or_default(), field("country", 40));
            let moved = before != next;
            if moved && !before.is_empty() {
                let at = self.load::<u64>(format!("countryat:{uid}")).await.unwrap_or(0);
                if Date::now().as_millis() < at + 30 * store::DAY { return fail("Country can be changed only after 30 days", 429); }
            }
            let profile = Profile {
                gender,
                username: field("username", 20),
                dob: field("dob", 10),
                country: field("country", 40),
                bio: field("bio", 150),
                photo: photo.or(old.and_then(|p| p.photo)),
            };
            if profile.username.is_empty() {
                return fail("Username is required", 400);
            }
            self.write(format!("user:{uid}"), &profile).await?;
            if moved { self.write(format!("countryat:{uid}"), &Date::now().as_millis()).await?; }
            self.code(&uid, &profile.country).await;
            if uploaded {
                self.write(format!("upat:photo:{uid}"), &Date::now().as_millis()).await?;
                self.image_changed(&uid).await?;
            }
            return Response::from_json(&json!({ "uid": uid }));
        }
        if path == "/api/family/act" && method == Method::Post {
            return self.family_act(&uid, old.map(|p| p.username).unwrap_or_default(), &body).await;
        }
        if path == "/api/families" && method == Method::Post {
            if old.is_none() {
                return fail("Save your profile first", 400);
            }
            let name = field("name", 20);
            if name.is_empty() {
                return fail("Family name is required", 400);
            }
            if self.load::<String>(format!("myfamily:{uid}")).await.is_some() {
                return fail("You already have a family", 400);
            }
            let coins = self.coins(&uid).await;
            if coins < FAMILY_COST {
                return fail("Not enough Ruby", 400);
            }
            let id = uuid::Uuid::new_v4().to_string();
            let family = Family { id: id.clone(), name, notice: field("notice", 100), owner: uid.clone(), members: 1, tag: field("tag", 10), ..Default::default() };
            if let Some(image) = body["image"].as_str().filter(|i| i.len() <= 90_000) {
                self.write(format!("familycover:{id}"), &image).await?;
            }
            self.write(format!("family:{id}"), &family).await?;
            self.write(format!("myfamily:{uid}"), &id).await?;
            self.set_coins(&uid, coins - FAMILY_COST).await?;
            return Response::from_json(&family);
        }
        if path == "/api/rooms" && method == Method::Post {
            let Some(user) = old else { return fail("Save your profile first", 400) };
            let wanted = field("id", 24);
            if CLUBS.iter().any(|c| c.0 == wanted) { return fail("Ready-made room ka naam aur picture fixed hain", 400); }
            // The app Owner may edit another user's room.
            let (mut target, mut user) = (uid.clone(), user);
            if wanted.len() == 24 && wanted != uid && self.owner(&uid).await {
                if let Some(other) = self.load::<Profile>(format!("user:{wanted}")).await { (target, user) = (wanted, other); }
            }
            let prev = self.load::<RoomInfo>(format!("room:{target}")).await.unwrap_or_default();
            let mut name = field("name", 24);
            if name.is_empty() {
                name = if prev.name.is_empty() { cut(&format!("{}'s room", user.username), 24) } else { prev.name };
            }
            let seats = body["seats"].as_u64().map(|n| n as u8).filter(|n| [3, 5, 8].contains(n));
            // 0-3 are free; 4 and above are bought themes t1..t16.
            let (mut background, mut bg_until) = (prev.background, prev.bg_until);
            if let Some(n) = body["background"].as_u64() {
                let inv = self.inventory(&uid).await;
                let id = format!("t{}", n.saturating_sub(3));
                if n <= 3 || (100..=108).contains(&n) {
                    (background, bg_until) = (n as u8, 0);
                } else if self.has_frame(&uid, &inv, &id).await {
                    (background, bg_until) = (n as u8, inv.owned.get(&id).copied().unwrap_or(0));
                }
            }
            if body["image"].is_string() && target == uid {
                if let Some(wait) = self.upload_wait(&uid, "cover").await { return fail(&wait, 429); }
            }
            let room = RoomInfo {
                pk_until: self.load::<RoomInfo>(format!("room:{target}")).await.map(|r| r.pk_until).unwrap_or(0),
                no: self.room_no(&target).await,
                id: target.clone(),
                name,
                owner: user.username,
                country: user.country,
                count: prev.count,
                seats: if background >= 100 { 8 } else { seats.unwrap_or(if prev.seats == 0 { 8 } else { prev.seats }) },
                background,
                bg_until,
            };
            if let Some(image) = body["image"].as_str().filter(|i| i.len() <= 90_000) {
                self.write(format!("cover:{target}"), &image).await?;
                self.write(format!("upat:cover:{target}"), &Date::now().as_millis()).await?;
                self.image_changed(&target).await?;
            }
            self.write(format!("room:{target}"), &room).await?;
            return Response::from_json(&room);
        }
        Response::error("Not found", 404)
    }
}

/// 64 bit picture code (difference hash): near-identical pictures get near-identical codes.
fn face_code(image: &str) -> Option<u64> {
    let bytes = STANDARD.decode(image).ok()?;
    let mut jpg = jpeg_decoder::Decoder::new(bytes.as_slice());
    let px = jpg.decode().ok()?;
    let info = jpg.info()?;
    let (w, h) = (info.width as usize, info.height as usize);
    if w < 9 || h < 8 { return None; }
    let step = px.len() / (w * h);
    let cell = |cx: usize, cy: usize| {
        let (mut sum, mut n) = (0u64, 0u64);
        for y in cy * h / 8..(cy + 1) * h / 8 {
            for x in cx * w / 9..(cx + 1) * w / 9 { sum += px[(y * w + x) * step] as u64; n += 1; }
        }
        sum / n.max(1)
    };
    Some((0..64).fold(0, |code, i| (code << 1) | u64::from(cell(i % 8, i / 8) > cell(i % 8 + 1, i / 8))))
}
