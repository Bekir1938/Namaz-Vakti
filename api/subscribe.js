import crypto from "crypto";

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const SUBS_HASH = "namaza:subs";

async function redisCmd(command) {
  if (!REDIS_URL || !REDIS_TOKEN) {
    throw new Error("Upstash Redis env degiskenleri eksik");
  }
  const res = await fetch(REDIS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(command)
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error || `Redis hatasi: ${res.status}`);
  }
  return data.result;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Sadece POST kabul edilir" });
  }

  try {
    const { subscription, city, district } = req.body || {};
    if (!subscription || typeof subscription.endpoint !== "string" || !subscription.endpoint) {
      return res.status(400).json({ ok: false, error: "Gecersiz subscription" });
    }

    const subId = crypto
      .createHash("sha256")
      .update(subscription.endpoint)
      .digest("hex")
      .slice(0, 24);

    const record = JSON.stringify({
      subId,
      subscription,
      city: String(city || "Kayseri"),
      district: String(district || "Merkez"),
      updatedAt: new Date().toISOString()
    });

    await redisCmd(["HSET", SUBS_HASH, subId, record]);

    return res.status(200).json({
      ok: true,
      subId,
      city: String(city || "Kayseri"),
      district: String(district || "Merkez")
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
