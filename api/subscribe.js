export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Sadece POST kabul edilir" });
  }

  try {
    const { subscription, city, district } = req.body || {};

    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ ok: false, error: "Eksik abonelik verisi" });
    }

    // İleride Upstash Redis / Vercel KV bağlandığında kayıt burada yapılacak.
    // Şimdilik uç nokta 200 dönerek istemci tarafını hazırlar.
    return res.status(200).json({
      ok: true,
      saved: true,
      city: city || "Kayseri",
      district: district || "Melikgazi"
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
