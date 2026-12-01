"use client";

import { useState } from "react";

export default function PartnerAttachForm() {
  const [status, setStatus] = useState<"idle" | "ok" | "err">("idle");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("idle");
    const form = e.currentTarget;
    const fd = new FormData(form);
    try {
      const res = await fetch("/api/partner-leads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not submit");
      setStatus("ok");
      form.reset();
    } catch (err) {
      setStatus("err");
      setError(err instanceof Error ? err.message : "Could not submit");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ac-form partner-form" onSubmit={onSubmit} id="attach-form">
      <div className="partner-form-grid">
        <label>
          Full name
          <input name="name" required autoComplete="name" placeholder="Your full name" />
        </label>
        <label>
          Mobile number
          <input name="phone" required autoComplete="tel" placeholder="10-digit WhatsApp number" />
        </label>
        <label>
          Email (optional)
          <input name="email" type="email" autoComplete="email" placeholder="you@email.com" />
        </label>
        <label>
          City
          <input name="city" required autoComplete="address-level2" defaultValue="Dehradun" />
        </label>
        <label>
          Vehicle brand
          <input name="brand" required placeholder="Maruti, Hyundai, Toyota…" />
        </label>
        <label>
          Model
          <input name="model" required placeholder="Swift, Innova, Creta…" />
        </label>
        <label>
          Manufacturing year
          <input name="year" placeholder="e.g. 2021" />
        </label>
        <label>
          Registration number
          <input name="registrationNo" placeholder="UK07…" />
        </label>
        <label>
          Vehicle category
          <select name="category" defaultValue="">
            <option value="">Select</option>
            <option value="hatchback">Hatchback</option>
            <option value="sedan">Sedan</option>
            <option value="suv">SUV</option>
            <option value="mpv">MPV / Innova class</option>
            <option value="luxury">Luxury</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Fuel type
          <select name="fuel" defaultValue="">
            <option value="">Select</option>
            <option value="Petrol">Petrol</option>
            <option value="Diesel">Diesel</option>
            <option value="CNG">CNG</option>
            <option value="Electric">Electric</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </label>
        <label>
          Transmission
          <select name="transmission" defaultValue="">
            <option value="">Select</option>
            <option value="Manual">Manual</option>
            <option value="Automatic">Automatic</option>
          </select>
        </label>
        <label>
          Available for
          <select name="serviceType" defaultValue="both">
            <option value="both">Self-drive and chauffeur</option>
            <option value="self_drive">Self-drive only</option>
            <option value="chauffeur">Chauffeur only</option>
          </select>
        </label>
        <label>
          Insurance validity
          <input name="insuranceValid" placeholder="Valid till / insurer note" />
        </label>
        <label>
          Permit / fitness note
          <input name="permitNote" placeholder="Commercial permit, fitness, etc." />
        </label>
      </div>

      <label>
        Preferred availability
        <textarea name="availabilityNote" rows={2} placeholder="Weekdays, weekends, peak season only…" />
      </label>
      <label>
        Additional message
        <textarea name="message" rows={3} placeholder="Anything else we should know" />
      </label>

      <label>
        Vehicle photographs (up to 6)
        <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple />
      </label>
      <label>
        RC document (optional — JPG/PNG/PDF)
        <input name="rc" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
      </label>

      <label className="partner-consent">
        <input name="consent" type="checkbox" required />
        <span>
          I consent to Arora Cars contacting me about this vehicle partnership and storing my details
          as described in the <a href="/privacy-policy">Privacy Policy</a>.
        </span>
      </label>

      <button type="submit" disabled={busy}>
        {busy ? "Submitting…" : "Attach Your Car"}
      </button>

      {status === "ok" && (
        <p className="partner-ok">
          Application received. Our team will review your details and call or WhatsApp you. This does
          not guarantee bookings or earnings.
        </p>
      )}
      {status === "err" && <p className="partner-err">{error}</p>}
    </form>
  );
}
