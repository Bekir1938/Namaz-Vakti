const ORDER = [
  ["Fajr", "İmsak"],
  ["Dhuhr", "Öğle"],
  ["Asr", "İkindi"],
  ["Maghrib", "Akşam"],
  ["Isha", "Yatsı"]
];

export default async function handler(req, res) {
  try {
    const now = new Date(
      new Date().toLocaleString("en-US", { timeZone: "Europe/Istanbul" })
    );
    const hm = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const sampleCity = "Kayseri";
    const r = await fetch(
      `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
        sampleCity
      )}&country=Turkey&method=13`
    );
    const j = await r.json();
    const timings = j?.data?.timings || {};

    const matched = ORDER.filter(
      ([key]) => String(timings[key] || "").split(" ")[0] === hm
    ).map(([, label]) => label);

    return res.status(200).json({
      ok: true,
      timeTR: hm,
      city: sampleCity,
      matchedPrayers: matched,
      subscribersReady: false
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
