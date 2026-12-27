import webpush from "web-push";

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const SUBS_HASH = "namaza:subs";

const ORDER = [
  ["Fajr", "İmsak"],
  ["Dhuhr", "Öğle"],
  ["Asr", "İkindi"],
  ["Maghrib", "Akşam"],
  ["Isha", "Yatsı"]
];

async function redisCmd(command) {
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

function getIstanbulParts() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const totalMinutes = Number(map.hour) * 60 + Number(map.minute);
  return {
    dayKey: `${map.year}-${map.month}-${map.day}`,
    hm: `${map.hour}:${map.minute}`,
    totalMinutes
  };
}

function toMinutes(hhmm) {
  const clean = String(hhmm || "").split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export default async function handler(req, res) {
  try {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
      return res.status(500).json({ ok: false, error: "VAPID anahtarlari eksik" });
    }
    if (!REDIS_URL || !REDIS_TOKEN) {
      return res.status(500).json({ ok: false, error: "Upstash Redis env eksik" });
    }

    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:admin@example.com",
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY
    );

    const rawHash = await redisCmd(["HGETALL", SUBS_HASH]);
    const entries = [];
    if (Array.isArray(rawHash)) {
      for (let i = 0; i < rawHash.length; i += 2) {
        const subId = rawHash[i];
        try {
          const parsed = JSON.parse(rawHash[i + 1]);
          if (parsed?.subscription?.endpoint) {
            entries.push({ subId, ...parsed });
          }
        } catch (e) {}
      }
    }

    if (entries.length === 0) {
      return res.status(200).json({ ok: true, subscribers: 0, sent: 0 });
    }

    const byCity = new Map();
    for (const item of entries) {
      const city = item.city || "Kayseri";
      if (!byCity.has(city)) byCity.set(city, []);
      byCity.get(city).push(item);
    }

    const { dayKey, hm, totalMinutes } = getIstanbulParts();
    let sent = 0;
    let cleaned = 0;

    for (const [city, citySubs] of byCity.entries()) {
      const url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
        city
      )}&country=Turkey&method=13`;
      const apiRes = await fetch(url);
      const apiJson = await apiRes.json();
      const timings = apiJson?.data?.timings || {};

      for (const [key, label] of ORDER) {
        const prayerMin = toMinutes(timings[key]);
        if (prayerMin === null) continue;

        const diff = totalMinutes - prayerMin;
        if (diff < 0 || diff >= 5) continue;

        const lockKey = `namaza:sent:${dayKey}:${city}:${key}`;
        const acquired = await redisCmd(["SET", lockKey, "1", "NX", "EX", "86400"]);
        if (!acquired) continue;

        const prayerTime = String(timings[key]).split(" ")[0];

        for (const sub of citySubs) {
          const payload = JSON.stringify({
            title: `${label} Vakti`,
            body: `${sub.district || "Merkez"}, ${city} icin vakit girdi (${prayerTime}).`,
            tag: `vakit-${dayKey}-${city}-${key}`
          });

          try {
            await webpush.sendNotification(sub.subscription, payload);
            sent += 1;
          } catch (err) {
            const status = err?.statusCode;
            if (status === 404 || status === 410) {
              await redisCmd(["HDEL", SUBS_HASH, sub.subId]);
              cleaned += 1;
            }
          }
        }
      }
    }

    return res.status(200).json({
      ok: true,
      timeTR: hm,
      subscribers: entries.length,
      citiesChecked: byCity.size,
      sent,
      cleaned
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
