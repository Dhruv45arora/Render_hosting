import type { Metadata } from "next";
import Link from "next/link";
import PartnerAttachForm from "@/components/PartnerAttachForm";
import { phoneHref, SITE_URL, whatsappHref } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import { mediaUrl } from "@/lib/media-url";
import JsonLd from "@/components/JsonLd";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Attach Your Car with AroraCars | Vehicle Partner Program Uttarakhand",
  description:
    "Partner with Arora Cars in Dehradun / Uttarakhand — submit your car for eligible rental and chauffeur booking opportunities. Transparent review, no guaranteed earnings.",
  alternates: { canonical: `${SITE_URL}/attach-your-car` },
  openGraph: {
    title: "Attach Your Car with AroraCars",
    description: "Your car. Your earnings potential. Our network — apply to partner with Arora Cars.",
    url: `${SITE_URL}/attach-your-car`,
  },
};

const BENEFITS = [
  {
    title: "Access to booking opportunities",
    body: "Eligible enquiries from travellers looking for cars in and around Dehradun and Uttarakhand routes we already serve.",
  },
  {
    title: "Professional coordination",
    body: "Our desk handles guest communication for dates, pickup points and basic trip notes so you are not fielding every cold call alone.",
  },
  {
    title: "Availability management",
    body: "You tell us when the car can work — weekdays, weekends or seasonal — and we match only when it fits.",
  },
  {
    title: "Transparent commercial terms",
    body: "Partnership terms are discussed before approval. We do not promise a fixed monthly income or guaranteed bookings.",
  },
  {
    title: "Owner support",
    body: "A single WhatsApp / phone desk for questions about documents, eligibility and next steps.",
  },
];

const STEPS = [
  "Submit your vehicle details on this page.",
  "Our team reviews the application.",
  "Verify documents and eligibility (RC, insurance, permits as applicable).",
  "Discuss commercial terms openly.",
  "Approve the partnership if both sides agree.",
  "Start receiving eligible booking opportunities when your car is available.",
];

export default async function AttachYourCarPage() {
  const settings = await getSettings();
  const wa = whatsappHref(
    settings.whatsapp,
    "Hi Arora Cars, I want to attach my car / discuss the vehicle partner program."
  );
  const hero = mediaUrl("/images/fleet/luxury-sedan-black.jpg");

  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Attach Your Car with AroraCars",
    description:
      "Partner with Arora Cars in Dehradun / Uttarakhand — submit your car for eligible rental and chauffeur booking opportunities.",
    url: `${SITE_URL}/attach-your-car`,
  };

  return (
    <main>
      <JsonLd data={webPage} />
      <nav className="ac-bc container" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span className="ac-bc-sep">/</span>
        <span>Attach Your Car</span>
      </nav>

      <section
        className="partner-hero"
        style={{ backgroundImage: `url(${hero})` }}
      >
        <div className="container partner-hero-inner">
          <p className="rd-eyebrow">Vehicle partner program</p>
          <h1 className="partner-hero-title">Earn Through Your Car – Partner with AroraCars</h1>
          <p className="partner-hero-sub">
            Your car. Your earnings potential. Our network — apply to make your vehicle available for
            eligible rental and chauffeur bookings coordinated from our Dehradun desk.
          </p>
          <div className="rd-hero-actions">
            <a className="rd-btn-signal" href="#attach-form">
              Attach Your Car
            </a>
            <a className="rd-btn-outline" href={phoneHref(settings.phone)}>
              Talk to Our Team
            </a>
            <a className="rd-btn-outline" href={wa} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </div>
        </div>
      </section>

      <section className="ac-section">
        <div className="ac-section-head">
          <span className="ac-section-badge">Benefits</span>
          <h2>Why owners partner with Arora Cars</h2>
          <p className="ac-section-sub">
            Real coordination — not guaranteed income. We only claim what we can deliver.
          </p>
        </div>
        <div className="ac-grid cols-3 container">
          {BENEFITS.map((b) => (
            <article className="ac-card" key={b.title}>
              <h3>{b.title}</h3>
              <p>{b.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="ac-section alt">
        <div className="ac-section-head">
          <span className="ac-section-badge">How it works</span>
          <h2>From application to eligible bookings</h2>
        </div>
        <ol className="partner-steps container">
          {STEPS.map((s, i) => (
            <li key={s}>
              <span className="partner-step-num">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="ac-section" id="apply">
        <div className="ac-section-head">
          <span className="ac-section-badge">Apply</span>
          <h2>Vehicle registration</h2>
          <p className="ac-section-sub">
            Submit accurate details. Documents are stored privately for review — not published on the
            website.
          </p>
        </div>
        <div className="container" style={{ maxWidth: 820 }}>
          <PartnerAttachForm />
        </div>
      </section>

      <section className="lead-band">
        <div className="container lead-band-inner">
          <div>
            <h2>Prefer to talk first?</h2>
            <p>Call or WhatsApp the Dehradun desk before you upload documents.</p>
          </div>
          <div className="lead-band-actions">
            <a className="rd-btn-signal" href={phoneHref(settings.phone)}>
              Call {settings.phone.replace(/\D/g, "").slice(-10)}
            </a>
            <a className="rd-btn-outline" href={wa} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
