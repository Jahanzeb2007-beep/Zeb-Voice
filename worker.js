const RTC = "https://rtc.live.cloudflare.com/v1";

// Sirf true/false lautata hai, koi secret bahar nahin jata.
async function check(url, token, body) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/health") {
      return new Response("Zeb Voice server chal raha hai");
    }
    const sfu = await check(`${RTC}/apps/${env.SFU_APP_ID}/sessions/new`, env.SFU_APP_TOKEN);
    const turn = await check(
      `${RTC}/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      env.TURN_KEY_API_TOKEN,
      JSON.stringify({ ttl: 60 }),
    );
    return Response.json({ sfu, turn });
  },
};
