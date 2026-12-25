//! Google and email sign-in. An account keeps one token, so its uid never changes.
use super::*;
const WEB_ID: &str = "773316307877-2qmbb8q2f6mctg7g5snb0hsvu415d3p7.apps.googleusercontent.com";

fn hash(pass: &str, salt: &str) -> String {
    let mut h = Sha256::digest(format!("{salt}:{pass}").as_bytes()).to_vec();
    for _ in 0..20000 { h = Sha256::digest([h.as_slice(), salt.as_bytes(), pass.as_bytes()].concat()).to_vec(); }
    h.iter().map(|b| format!("{b:02x}")).collect()
}

impl Directory {
    // A first sign-in adopts the guest token, unless that guest already has an account.
    async fn adopt(&self, guest: &str) -> Result<String> {
        let free = !guest.is_empty() && self.load::<bool>(format!("linked:{}", uid_of(guest))).await.is_none();
        let token = if free { guest.to_string() } else { uuid::Uuid::new_v4().to_string() };
        self.write(format!("linked:{}", uid_of(&token)), &true).await?;
        Ok(token)
    }

    async fn wear_official(&self, uid: &str) -> Result<()> {
        if self.role(uid).await != roles::OFFICIAL { return Ok(()); }
        let mut inv = self.inventory(uid).await;
        if inv.worn.is_empty() {
            inv.worn = "official".into();
            self.write(format!("inv:{uid}"), &inv).await?;
        }
        Ok(())
    }

    async fn google_photo(&self, uid: &str, link: &str) {
        let Ok(url) = Url::parse(link) else { return };
        let Ok(mut res) = Fetch::Url(url).send().await else { return };
        if let Ok(bytes) = res.bytes().await {
            let text = STANDARD.encode(bytes);
            if res.status_code() == 200 && text.len() <= 90_000 && self.load::<String>(format!("gphoto:{uid}")).await.as_ref() != Some(&text) {
                self.write(format!("gphoto:{uid}"), &text).await.ok();
                self.write(format!("imgv:{uid}"), &Date::now().as_millis()).await.ok();
            }
        }
    }

    // Only an account that proved its email with Google can set a password.
    pub(crate) async fn set_password(&self, token: &str, body: &Value) -> Result<Response> {
        let pass = body["password"].as_str().unwrap_or_default();
        if pass.len() < 8 || pass.len() > 100 { return fail("Password needs 8+ characters", 400); }
        let Some(email) = self.load::<String>(format!("email:{}", uid_of(token))).await else { return fail("Sign in with Google first", 401) };
        let salt = uuid::Uuid::new_v4().to_string();
        self.write(format!("acct:p:{email}"), &(token.to_string(), salt.clone(), hash(pass, &salt))).await?;
        Response::from_json(&json!({}))
    }

    pub(crate) async fn login(&self, body: Value) -> Result<Response> {
        let s = |k: &str| body[k].as_str().unwrap_or_default().to_string();
        let guest = s("guest");
        if !s("google").is_empty() {
            let id: String = s("google").chars().filter(|c| c.is_ascii_alphanumeric() || "-_.".contains(*c)).collect();
            let url = Url::parse(&format!("https://oauth2.googleapis.com/tokeninfo?id_token={id}"))?;
            let info: Value = Fetch::Url(url).send().await?.json().await?;
            if info["aud"] != WEB_ID || info["email_verified"] != "true" { return fail("Google sign-in failed", 401); }
            let email = info["email"].as_str().unwrap_or_default().to_lowercase();
            let key = format!("acct:g:{}", info["sub"].as_str().unwrap_or_default());
            let device = s("device");
            let used = !device.is_empty() && self.load::<bool>(format!("devacct:{device}")).await == Some(true);
            let token = match self.load::<String>(key.clone()).await {
                Some(t) => t,
                None if used && !email.eq_ignore_ascii_case(crate::data::OWNER) => return fail("This phone already has an account. Sign in with that one.", 409),
                None => self.adopt(&guest).await?,
            };
            if !device.is_empty() { self.write(format!("devacct:{device}"), &true).await?; }
            self.write(key, &token).await?;
            let uid = uid_of(&token);
            self.write(format!("email:{uid}"), &email).await?;
            // Keep the Google picture until the user uploads their own.
            self.google_photo(&uid, info["picture"].as_str().unwrap_or_default()).await;
            self.wear_official(&uid).await?;
            return Response::from_json(&json!({ "token": token }));
        }
        let (email, pass) = (s("email").trim().to_lowercase(), s("password"));
        if !email.contains('@') || email.len() > 100 || pass.len() < 8 || pass.len() > 100 { return fail("Enter an email and a password of 8+ characters", 400); }
        let key = format!("acct:p:{email}");
        let saved = self.load::<(String, String, String)>(key.clone()).await;
        match saved {
            Some((t, salt, h)) if hash(&pass, &salt) == h => Response::from_json(&json!({ "token": t })),
            _ => fail("Wrong email or password", 401),
        }
    }
}
