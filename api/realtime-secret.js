export default async function handler(req, res) {
  try {
    const key = process.env.SIGN_SPEAK_API_KEY;
    if (!key) return res.status(500).json({ error: "SIGN_SPEAK_API_KEY is missing" });

    const r = await fetch("https://api.sign-speak.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        expires_after_seconds: 120,
        session: { modalities: ["slr"], slr: { model: "iris.5.glance" } },
      }),
    });

    const text = await r.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { raw: text }; }
    return res.status(r.status).json(body);
  } catch (err) {
    return res.status(500).json({ error: String(err?.message ?? err) });
  }
}