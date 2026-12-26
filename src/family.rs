use super::*;

#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(default)]
pub struct Member { pub(crate) uid: String, name: String, role: String, day: u64 }
#[derive(Serialize, Deserialize, Clone)]
pub struct Msg { name: String, text: String }

pub(crate) fn today() -> u64 { Date::now().as_millis() / 86_400_000 }

// weekly (Monday, UTC) and calendar-month reset
pub(crate) fn roll(f: &mut Family) {
    let day = today();
    let week = (day + 3) / 7;
    let z = day + 719_468;
    let e = z % 146_097;
    let y = (e - e / 1460 + e / 36_524 - e / 146_096) / 365;
    let d = e - (365 * y + y / 4 - y / 100);
    let month = (z / 146_097 * 400 + y) * 12 + (5 * d + 2) / 153;
    if f.week != week { f.week = week; f.weekly = 0; }
    if f.month != month { f.month = month; f.monthly = 0; }
}

impl Directory {
    pub(crate) async fn family_home(&self, uid: &str) -> Option<Family> {
        let id = self.load::<String>(format!("myfamily:{uid}")).await?;
        let mut f = self.load::<Family>(format!("family:{id}")).await?;
        if f.people.is_empty() {
            let name = self.load::<Profile>(format!("user:{}", f.owner)).await.map(|p| p.username).unwrap_or_default();
            f.people.push(Member { uid: f.owner.clone(), name, role: "leader".into(), day: 0 });
        }
        if !f.people.iter().any(|p| p.uid == uid && p.role != "member" && !p.role.is_empty()) {
            f.requests.clear();
        }
        roll(&mut f);
        Some(f)
    }

    pub(crate) async fn family_act(&self, uid: &str, name: String, body: &Value) -> Result<Response> {
        let text = |k: &str, n: usize| cut(body[k].as_str().unwrap_or(""), n);
        let action = text("action", 12);
        let target = text("target", 64);
        let mine = self.load::<String>(format!("myfamily:{uid}")).await;
        let id = if action == "apply" { text("family", 64) } else { mine.clone().unwrap_or_default() };
        let Some(mut f) = self.load::<Family>(format!("family:{id}")).await else { return fail("Family not found", 404) };
        if f.people.is_empty() {
            let owner = self.load::<Profile>(format!("user:{}", f.owner)).await.map(|p| p.username).unwrap_or_default();
            f.people.push(Member { uid: f.owner.clone(), name: owner, role: "leader".into(), day: 0 });
        }
        let role = f.people.iter().find(|p| p.uid == uid).map(|p| p.role.clone()).unwrap_or_default();
        let other = f.people.iter().find(|p| p.uid == target).map(|p| p.role.clone()).unwrap_or_default();
        let leader = role == "leader";
        let boss = leader || role == "co";
        let staff = boss || role == "admin";
        let above = leader || (role == "co" && other != "leader" && other != "co");
        roll(&mut f);
        match action.as_str() {
            "apply" if mine.is_none() && !name.is_empty() => {
                if !f.requests.iter().any(|r| r.uid == uid) {
                    f.requests.push(Member { uid: uid.into(), name, role: "member".into(), day: 0 });
                }
            }
            "approve" if staff => {
                let Some(i) = f.requests.iter().position(|r| r.uid == target) else { return fail("Request not found", 404) };
                let m = f.requests.remove(i);
                if self.load::<String>(format!("myfamily:{target}")).await.is_none() {
                    if f.people.len() >= 100 { return fail("Family is full", 400); }
                    self.write(format!("myfamily:{target}"), &id).await?;
                    f.people.push(m);
                }
            }
            "reject" if staff => f.requests.retain(|r| r.uid != target),
            "role" if above && !other.is_empty() && other != "leader" => {
                let new = text("role", 8);
                if !["admin", "member"].contains(&new.as_str()) && !(leader && new == "co") { return fail("Not allowed", 403); }
                let limit = match new.as_str() { "co" => 2, "admin" => 5, _ => usize::MAX };
                if other != new && f.people.iter().filter(|p| p.role == new).count() >= limit {
                    return fail(if new == "co" { "Only 2 Co-Leaders are allowed" } else { "Only 5 Admins are allowed" }, 400);
                }
                for p in f.people.iter_mut().filter(|p| p.uid == target) { p.role = new.clone(); }
            }
            "transfer" if leader && !other.is_empty() && target != uid => {
                let old_role = if f.people.iter().filter(|p| p.role == "co" && p.uid != target).count() < 2 { "co" } else { "member" };
                for p in f.people.iter_mut() {
                    if p.uid == target { p.role = "leader".into(); } else if p.uid == uid { p.role = old_role.into(); }
                }
                f.owner = target.clone();
            }
            "kick" if above && !other.is_empty() && target != uid && other != "leader" => {
                f.people.retain(|p| p.uid != target);
                self.state.storage().delete(&format!("myfamily:{target}")).await?;
            }
            "leave" if !role.is_empty() && !leader => {
                f.people.retain(|p| p.uid != uid);
                self.state.storage().delete(&format!("myfamily:{uid}")).await?;
            }
            "disband" if leader => {
                for p in &f.people { self.state.storage().delete(&format!("myfamily:{}", p.uid)).await?; }
                self.state.storage().delete(&format!("family:{id}")).await?;
                return Response::from_json(&json!({}));
            }
            "edit" if boss => {
                let new = text("name", 20);
                if !new.is_empty() { f.name = new; }
                f.notice = text("notice", 100);
                f.tag = text("tag", 10);
            }
            "chat" if !role.is_empty() => {
                let message = text("text", 200);
                if !message.is_empty() { f.chat.push(Msg { name, text: message }); }
                if f.chat.len() > 50 { f.chat.remove(0); }
            }
            "checkin" if !role.is_empty() => {
                let day = Date::now().as_millis() / 86_400_000;
                for p in f.people.iter_mut().filter(|p| p.uid == uid) {
                    if p.day == day { return fail("You already claimed today's reward", 400); }
                    p.day = day;
                }
                f.exp += 700;
                f.weekly += 700;
                f.monthly += 700;
            }
            "task30" | "task60" if !role.is_empty() => {
                let need: u64 = if action == "task30" { 30 } else { 60 };
                let day = today();
                if self.load::<u64>(format!("mic:{uid}:{day}")).await.unwrap_or(0) < need * 60_000 {
                    return fail("Not enough mic time yet (it is counted when you leave the seat)", 400);
                }
                let claimed = format!("claim:{uid}:{day}:{action}");
                if self.load::<bool>(claimed.clone()).await.is_some() { return fail("You already claimed today's reward", 400); }
                self.write(claimed, &true).await?;
                f.exp += 700;
                f.weekly += 700;
                f.monthly += 700;
            }
            _ => return fail("Not allowed", 403),
        }
        f.members = f.people.len() as u32;
        self.write(format!("family:{id}"), &f).await?;
        Response::from_json(&json!({}))
    }
}
