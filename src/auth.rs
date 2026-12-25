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

    // Mails a 6 digit code through Brevo (secret BREVO_API_KEY).
    pub(crate) async fn send_code(&self, body: Value, ip: String) -> Result<Response> {
        let email = body["email"].as_str().unwrap_or_default().trim().to_lowercase();
        let pass = body["password"].as_str().unwrap_or_default();
        if !email.contains('@') || email.len() > 100 || pass.len() < 8 || pass.len() > 100 { return fail("Enter an email and a password of 8+ characters", 400); }
        if let Some((t, _, _)) = self.load::<(String, String, String)>(format!("acct:p:{email}")).await {
            if self.load::<String>(format!("email:{}", uid_of(&t))).await.is_some() { return fail("Account already exists, please sign in", 409); }
        }
        let now = Date::now().as_millis();
        let key = format!("otp:{email}");
        if let Some((_, _, sent, _)) = self.load::<(String, u64, u64, u8)>(key.clone()).await {
            if now < sent + 60_000 { return fail("Wait one minute before asking again", 429); }
        }
        let limit = format!("otpip:{ip}:{}", now / 3_600_000);
        let count = self.load::<u32>(limit.clone()).await.unwrap_or(0);
        if count >= 10 { return fail("Too many codes, try later", 429); }
        let Ok(api) = self.env.secret("BREVO_API_KEY") else { return fail("Email codes are not set up yet. Use Google.", 503) };
        let code = format!("{:06}", uuid::Uuid::new_v4().as_u128() % 1_000_000);
        let from = self.env.var("MAIL_FROM").map(|v| v.to_string()).unwrap_or_else(|_| crate::data::OWNER.into());
        let mail = json!({ "sender": { "name": "Zeb Voice", "email": from }, "to": [{ "email": email }], "subject": "Your Zeb Voice code", "textContent": format!("Your Zeb Voice code is {code}. It works for 10 minutes.") });
        let headers = Headers::new();
        headers.set("api-key", &api.to_string())?;
        headers.set("content-type", "application/json")?;
        let mut init = RequestInit::new();
        init.with_method(Method::Post).with_headers(headers).with_body(Some(mail.to_string().into()));
        let res = Fetch::Request(Request::new_with_init("https://api.brevo.com/v3/smtp/email", &init)?).send().await?;
        if res.status_code() >= 300 { return fail("Could not send the email, try again later", 502); }
        self.write(limit, &(count + 1)).await?;
        self.write(key, &(hash(&code, &email), now + 600_000, now, 0u8)).await?;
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
            let token = match self.load::<String>(key.clone()).await { Some(t) => t, None => self.adopt(&guest).await? };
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
        if body["create"].as_bool() != Some(true) {
            return match saved {
                Some((t, salt, h)) if hash(&pass, &salt) == h => Response::from_json(&json!({ "token": t })),
                _ => fail("Wrong email or password", 401),
            };
        }
        // A new account needs the code that was mailed to this address.
        let otp_key = format!("otp:{email}");
        let Some((code_hash, until, sent, tries)) = self.load::<(String, u64, u64, u8)>(otp_key.clone()).await else { return fail("Tap Get code first", 400) };
        if Date::now().as_millis() > until || tries >= 5 { return fail("Code expired, get a new one", 400); }
        if hash(&s("code"), &email) != code_hash {
            self.write(otp_key, &(code_hash, until, sent, tries + 1)).await?;
            return fail("Wrong code", 401);
        }
        self.state.storage().delete(&otp_key).await?;
        // An old account that never proved its email keeps its data, except for the owner: that one starts clean.
        let token = match saved {
            Some((t, _, _)) if !email.eq_ignore_ascii_case(crate::data::OWNER) => t,
            Some(_) => self.adopt("").await?,
            None => self.adopt(&guest).await?,
        };
        let salt = uuid::Uuid::new_v4().to_string();
        self.write(key, &(token.clone(), salt.clone(), hash(&pass, &salt))).await?;
        let uid = uid_of(&token);
        self.write(format!("email:{uid}"), &email).await?;
        self.wear_official(&uid).await?;
        Response::from_json(&json!({ "token": token }))
    }
}
