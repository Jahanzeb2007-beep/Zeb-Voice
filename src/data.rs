//! Data Center: coin sellers and coin transfers.
use super::*;

/// The owner is always Official, once Google or an email code has proved the address.
pub(crate) const OWNER: &str = "03440512068j@gmail.com";

#[derive(Serialize, Deserialize, Clone)]
pub struct Seller {
    pub uid: String,
    pub name: String,
    pub whatsapp: String,
    pub cnic: String, // private: only the Official ever receives this
    pub role: String,
}

impl Directory {
    // Officials are listed in the Cloudflare secret OFFICIAL_IDS (comma separated).
    pub(crate) async fn role(&self, uid: &str) -> String {
        let officials = self.env.var("OFFICIAL_IDS").map(|v| v.to_string()).unwrap_or_default();
        if !uid.is_empty() && officials.split(',').any(|x| x.trim() == uid) {
            return roles::OFFICIAL.into();
        }
        // Only a Google-verified email counts, listed in the secret OFFICIAL_EMAILS.
        if let Some(email) = self.load::<String>(format!("email:{uid}")).await {
            let list = self.env.var("OFFICIAL_EMAILS").map(|v| v.to_string()).unwrap_or_default();
            if email.eq_ignore_ascii_case(OWNER) || list.split(',').any(|x| x.trim().eq_ignore_ascii_case(&email)) { return roles::OFFICIAL.into(); }
        }
        if self.load::<bool>(format!("official:{uid}")).await == Some(true) { return roles::OFFICIAL.into(); }
        self.load::<Seller>(format!("seller:{uid}")).await.map(|s| s.role).unwrap_or_default()
    }

    pub(crate) async fn sellers(&self) -> Result<Vec<Seller>> {
        let map = self.state.storage().list_with_options(ListOptions::new().prefix("seller:")).await?;
        let mut list = Vec::new();
        for key in map.keys() {
            if let Some(k) = key?.as_string() {
                if let Some(s) = self.load::<Seller>(k).await { list.push(s); }
            }
        }
        list.sort_by_key(|s| s.role != roles::OFFICIAL_SELLER);
        Ok(list)
    }

    pub(crate) async fn log(&self, uid: &str) -> Vec<Value> {
        self.load(format!("log:{uid}")).await.unwrap_or_default()
    }

    async fn add_log(&self, uid: &str, entry: Value) -> Result<()> {
        let mut log = self.log(uid).await;
        log.insert(0, entry);
        log.truncate(50);
        self.write(format!("log:{uid}"), &log).await
    }

    async fn send(&self, from: &str, to: &str, amount: u64) -> std::result::Result<(), &'static str> {
        let role = self.role(from).await;
        if role.is_empty() { return Err("Not allowed"); }
        if amount == 0 { return Err("Enter the number of Ruby"); }
        // Only unlimited senders may add coins to their own account.
        let own = from == to;
        if own && !roles::endless(&role) { return Err("You cannot send to yourself"); }
        let amount = amount.min(roles::ENDLESS);
        let Some(user) = self.load::<Profile>(format!("user:{to}")).await else { return Err("No user has this ID") };
        let target = self.role(to).await;
        if !own && !roles::can_send(&role, &target) { return Err("You cannot send Ruby to this account"); }
        let left = self.stock(from).await.checked_sub(amount).ok_or("Not enough Ruby")?;
        let keep = target == roles::SELLER;
        let new = if keep { self.stock(to).await } else { self.coins(to).await }.saturating_add(amount).min(roles::ENDLESS);
        let sender = self.load::<Profile>(format!("user:{from}")).await.map(|p| p.username).unwrap_or_default();
        let at = Date::now().as_millis();
        let saved: Result<()> = async {
            if role == roles::SELLER { self.write(format!("stock:{from}"), &left).await?; }
            if keep { self.write(format!("stock:{to}"), &new).await?; } else { self.set_coins(to, new).await?; }
            self.add_log(from, json!({ "at": at, "coins": amount, "name": user.username, "sent": true })).await?;
            self.add_log(to, json!({ "at": at, "coins": amount, "name": sender, "sent": false })).await
        }.await;
        saved.map_err(|_| "Could not save, check the balance before trying again")
    }

    async fn data_view(&self, uid: &str) -> Result<Response> {
        let role = self.role(uid).await;
        let sellers = if role == roles::OFFICIAL { self.sellers().await? } else { Vec::new() };
        let mut staff: Vec<Seller> = Vec::new();
        if role == roles::OFFICIAL {
            let map = self.state.storage().list_with_options(ListOptions::new().prefix("staff:")).await?;
            for key in map.keys() {
                if let Some(k) = key?.as_string() {
                    if let Some(x) = self.load::<Seller>(k).await { staff.push(x); }
                }
            }
        }
        Response::from_json(&json!({ "staff": staff, "role": role, "owner": self.owner(uid).await, "wallet": self.coins(uid).await, "coins": self.stock(uid).await, "sellers": sellers, "log": self.log(uid).await }))
    }

    pub(crate) async fn data(&self, uid: &str, path: &str, body: &Value) -> Result<Response> {
        if self.lion(uid).await { return fail("Not working", 403); }
        let role = self.role(uid).await;
        if role.is_empty() {
            return fail("Only for the Official and Ruby sellers", 403);
        }
        let field = |k: &str, n: usize| cut(body[k].as_str().unwrap_or(""), n);
        let mut target = field("uid", 24).to_lowercase();
        // The Data Center accepts a public ID (PAK001) as well.
        if let Some(owner) = self.load::<String>(format!("idowner:{target}")).await { target = owner; }
        let amount = body["coins"].as_u64().unwrap_or(0);
        if path == "/api/data/appcs" {
            if !self.owner(uid).await { return fail("Only the Owner can do this", 403); }
            if self.load::<Profile>(format!("user:{target}")).await.is_none() { return fail("No user has this ID", 400); }
            if body["remove"].as_bool() == Some(true) {
                self.state.storage().delete(&format!("csuntil:{target}")).await?;
            } else {
                self.write(format!("csuntil:{target}"), &(Date::now().as_millis() + 30 * store::DAY)).await?;
                let coins = self.coins(&target).await;
                self.set_coins(&target, coins.max(STAFF_SEED)).await?;
            }
        } else if path == "/api/data/globalcs" {
            if !self.owner(uid).await { return fail("Only the Owner can do this", 403); }
            if self.load::<Profile>(format!("user:{target}")).await.is_none() { return fail("No user has this ID", 400); }
            let mut list: Vec<String> = self.load(format!("badge:{target}")).await.unwrap_or_default();
            list.retain(|b| b != "globalcs");
            if body["remove"].as_bool() != Some(true) { list.push("globalcs".into()); }
            self.write(format!("badge:{target}"), &list).await?;
        } else if path == "/api/data/send" {
            if let Err(e) = self.send(uid, &target, amount).await { return fail(e, 400); }
        } else if path == "/api/data/staff" {
            if role != roles::OFFICIAL { return fail("Only the Official can do this", 403); }
            let job = field("role", 20);
            if !["agency", "manager", "bdadmin", "host", "cs"].contains(&job.as_str()) { return fail("Choose the role", 400); }
            let key = format!("staff:{job}:{target}");
            let mut list: Vec<String> = self.load(format!("badge:{target}")).await.unwrap_or_default();
            list.retain(|b| b != &job);
            if body["remove"].as_bool() == Some(true) {
                self.state.storage().delete(&key).await?;
            } else {
                let digits = |k: &str| body[k].as_str().unwrap_or("").chars().filter(char::is_ascii_digit).collect::<String>();
                let person = Seller { uid: target.clone(), name: field("name", 30), whatsapp: digits("whatsapp"), cnic: digits("cnic"), role: job.clone() };
                if self.load::<Profile>(format!("user:{target}")).await.is_none() { return fail("No user has this ID. They must save their profile first", 400); }
                if person.name.is_empty() { return fail("Enter the name", 400); }
                if !(10..=15).contains(&person.whatsapp.len()) { return fail("WhatsApp number with country code, e.g. 92300...", 400); }
                if job == "cs" && person.cnic.len() != 13 { return fail("CNIC must be 13 digits", 400); }
                self.write(key, &person).await?;
                list.push(job);
            }
            self.write(format!("badge:{target}"), &list).await?;
        } else if path == "/api/data/badge" {
            if role != roles::OFFICIAL { return fail("Only the Official can do this", 403); }
            let badge = field("badge", 12);
            if !crate::store::BADGES.contains(&badge.as_str()) { return fail("Choose a frame", 400); }
            if self.load::<Profile>(format!("user:{target}")).await.is_none() { return fail("No user has this ID", 400); }
            let mut list: Vec<String> = self.load(format!("badge:{target}")).await.unwrap_or_default();
            if body["remove"].as_bool() == Some(true) { list.retain(|b| b != &badge); } else if !list.contains(&badge) { list.push(badge); }
            self.write(format!("badge:{target}"), &list).await?;
        } else if path == "/api/data/seller" || path == "/api/data/remove" {
            if role != roles::OFFICIAL { return fail("Only the Official can do this", 403); }
            if path == "/api/data/remove" {
                self.state.storage().delete(&format!("seller:{target}")).await?;
            } else {
                let digits = |k: &str| body[k].as_str().unwrap_or("").chars().filter(char::is_ascii_digit).collect::<String>();
                let seller = Seller { uid: target.clone(), name: field("name", 30), whatsapp: digits("whatsapp"), cnic: digits("cnic"), role: field("role", 20) };
                if self.load::<Profile>(format!("user:{target}")).await.is_none() { return fail("No user has this ID. They must save their profile first", 400); }
                if self.role(&target).await == roles::OFFICIAL { return fail("This is an Official account", 400); }
                if seller.name.is_empty() { return fail("Enter the name", 400); }
                if !(10..=15).contains(&seller.whatsapp.len()) { return fail("WhatsApp number with country code, e.g. 92300...", 400); }
                if seller.cnic.len() != 13 { return fail("CNIC must be 13 digits", 400); }
                if seller.role != roles::SELLER && seller.role != roles::OFFICIAL_SELLER { return fail("Choose the seller type", 400); }
                self.write(format!("seller:{target}"), &seller).await?;
                if amount > 0 && !roles::endless(&seller.role) {
                    if let Err(e) = self.send(uid, &target, amount).await { return fail(e, 400); }
                }
            }
        }
        self.data_view(uid).await
    }
}
