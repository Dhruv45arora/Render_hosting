import type { Metadata } from "next";
import Link from "next/link";
import VehicleCard from "@/components/VehicleCard";
import VehicleSearch from "@/components/VehicleSearch";
import QuoteForm from "@/components/QuoteForm";
import { getFeaturedVehicles } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { CATEGORY_HUBS, phoneHref, SITE_URL, whatsappHref } from "@/lib/constants";
import JsonLd from "@/components/JsonLd";
import { localBusinessSchema } from "@/lib/schema-org";
import { mediaUrl } from "@/lib/media-url";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Arora Cars | Car, Bike & Scooty Rental in Dehradun",
  description:
    "Vehicle rental in Dehradun from Clock Tower — cars with or without driver, bikes, Activa, autos and Tempo. Mussoorie, Rishikesh, Haridwar, airport pickup. Call 8445619130.",
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: {
    title: "Arora Cars | Vehicle Rental in Dehradun",
    description:
      "Self drive and chauffeur cars, bikes, scooty, autos, SUVs and Tempo Traveller from Clock Tower, Dehradun.",
    url: SITE_URL,
  },
};

const ROUTES = [
  { code: "MSR", name: "Mussoorie", km: "34", time: "1h 15m", path: "/car-rental-dehradun-to-mussoorie" },
  { code: "RSK", name: "Rishikesh", km: "43", time: "1h 05m", path: "/car-rental-dehradun-to-rishikesh" },
  { code: "HDW", name: "Haridwar", km: "52", time: "1h 20m", path: "/car-rental-dehradun-to-haridwar" },
  { code: "CHD", name: "Char Dham", km: "210+", time: "Multi-day", path: "/car-rental-char-dham-yatra" },
];

const UK_DEALS = [
  { href: "/car-rental-dehradun", title: "Dehradun cars", blurb: "Self drive or with driver — Clock Tower desk." },
  { href: "/jolly-grant-airport-car-rental", title: "Airport pickup", blurb: "DED → city, Mussoorie, Rishikesh." },
  { href: "/car-rental-dehradun-to-mussoorie", title: "Dehradun → Mussoorie", blurb: "Hill day trips and overnight." },
  { href: "/car-rental-dehradun-to-rishikesh", title: "Dehradun → Rishikesh", blurb: "Ganga belt runs and weekend drops." },
  { href: "/car-rental-dehradun-to-haridwar", title: "Dehradun → Haridwar", blurb: "Station / temple transfers." },
  { href: "/taxi", title: "Uttarakhand taxi", blurb: "Quotes for Garhwal & Kumaon routes." },
  { href: "/taxi-service-in-rishikesh", title: "Rishikesh taxi", blurb: "Local sightseeing & outstation." },
  { href: "/taxi-service-in-haridwar", title: "Haridwar taxi", blurb: "Station, hotels, Char Dham legs." },
  { href: "/taxi-service-in-nainital", title: "Nainital taxi", blurb: "Lake district chauffeur runs." },
  { href: "/car-rental-char-dham-yatra", title: "Char Dham", blurb: "Multi-day yatra vehicle planning." },
  { href: "/bike-rental-dehradun", title: "Bikes & hills", blurb: "Bullet, Himalayan, Mussoorie rides." },
  { href: "/three-wheeler-auto-rental-dehradun", title: "Auto / e-rickshaw", blurb: "City passenger & day packages." },
];

const WHY = [
  {
    title: "No delays",
    body: "Clear pickup windows for Clock Tower, ISBT, railway and Jolly Grant — confirmed on the call before you leave.",
  },
  {
    title: "Premium support",
    body: "One Dehradun desk for self drive, chauffeur, bikes, scooty, autos and Tempo — WhatsApp or phone, same number.",
  },
  {
    title: "Hill-ready fleet",
    body: "Cars and bikes listed for Mussoorie, Rishikesh, Haridwar and Char Dham runs from the live garage.",
  },
  {
    title: "Diverse selection",
    body: "Hatchbacks to Innova, Fortuner, Bullet, Activa, auto and Tempo Traveller — book what you actually need.",
  },
];

export default async function HomePage() {
  const [vehicles, settings] = await Promise.all([getFeaturedVehicles(8), getSettings()]);
  const wa = whatsappHref(settings.whatsapp, "Hi Arora Cars, I want to book a vehicle in Dehradun.");
  const heroImg = mediaUrl("/images/destinations/mussoorie-hills.jpg");
  const whyImg = mediaUrl("/images/fleet/luxury-sedan-black.jpg");
  const promoCar = mediaUrl("/images/fleet/luxury-suv-white.jpg");
  const promoSuv = mediaUrl("/images/fleet/suv-fortuner-white.jpg");

  return (
    <main>
      <JsonLd data={localBusinessSchema(settings.phone, settings.email)} />

      <section
        className="rd-hero"
        id="top"
        style={{ backgroundImage: `url(${heroImg})` }}
      >
        <div className="rd-hero-inner container">
          <div>
            <div className="rd-eyebrow">Dehradun · Uttarakhand</div>
            <h1 className="rd-hero-title">
              ARORA
              <br />
              CARS
            </h1>
            <p className="rd-hero-sub">
              Premium car, bike and scooty rental from Dehradun — self drive or with driver — for
              Mussoorie, Rishikesh, Haridwar and Char Dham. Same desk for Uttarakhand taxi quotes.
            </p>
            <VehicleSearch variant="hero" />
            <div className="rd-hero-actions">
              <a className="rd-btn-signal" href={phoneHref(settings.phone)}>
                Call {settings.phone.replace(/\D/g, "").slice(-10)}
              </a>
              <a className="rd-btn-outline" href={wa} target="_blank" rel="noopener noreferrer">
                WhatsApp book
              </a>
              <Link className="rd-btn-outline" href="/car-rental-dehradun">
                Car rental hub
              </Link>
            </div>
          </div>
          <div className="rd-board">
            <div className="rd-board-head">
              <span>POPULAR ROUTES</span>
              <span style={{ color: "#7ee787" }}>● LIVE</span>
            </div>
            {ROUTES.map((r) => (
              <Link className="rd-board-row" href={r.path} key={r.code}>
                <span className="rd-board-code">{r.code}</span>
                <span>{r.name}</span>
                <span className="rd-board-km">{r.km} KM</span>
                <span className="rd-board-time">{r.time}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="book-bar">
        <div className="book-bar-panel">
          <QuoteForm
            variant="bar"
            defaultCity="Dehradun"
            whatsapp={settings.whatsapp}
            submitLabel="Book Now"
            sourceSlug=""
            pageType="home"
            intent="booking-bar"
          />
        </div>
      </div>

      <section className="lead-band">
        <div className="container lead-band-inner">
          <div>
            <h2>Need a vehicle today in Dehradun or Uttarakhand?</h2>
            <p>
              Tell us pickup point (Clock Tower, ISBT, railway, Jolly Grant) and destination — we
              confirm car, bike, scooty, auto or taxi on the same number.
            </p>
          </div>
          <div className="lead-band-actions">
            <a className="rd-btn-signal" href={phoneHref(settings.phone)}>
              Call now
            </a>
            <a className="rd-btn-outline" href={wa} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
            <Link className="rd-btn-outline" href="/contact-book-now">
              Enquiry form
            </Link>
          </div>
        </div>
      </section>

      <section className="ac-section">
        <div className="ac-section-head">
          <span className="ac-section-badge">Why Arora Cars</span>
          <h2>Premium rental, local desk</h2>
          <p className="ac-section-sub">
            Built for hill roads and city pickups — not a marketplace of anonymous listings.
          </p>
        </div>
        <div className="container why-grid">
          <div className="why-photo" style={{ backgroundImage: `url(${whyImg})` }} role="img" aria-label="Arora Cars vehicle" />
          <div className="why-cards">
            {WHY.map((item) => (
              <article className="why-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="ac-section alt">
        <div className="ac-section-head">
          <span className="ac-section-badge">What we rent</span>
          <h2>Vehicle rental from Dehradun</h2>
          <p className="ac-section-sub">
            Open a hub for the service you need — then book a live vehicle. Search above if you
            already know the model.
          </p>
        </div>
        <div className="ac-grid cols-4 container">
          {CATEGORY_HUBS.map((c) => (
            <Link key={c.slug} href={`/${c.slug}`} className="ac-card">
              <h3>{c.label}</h3>
              <p>{c.blurb || `Browse ${c.label.toLowerCase()} options and book from the live fleet.`}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="ac-section">
        <div className="ac-section-head">
          <span className="ac-section-badge">Our fleet</span>
          <h2>Available to book</h2>
        </div>
        <div className="ac-grid cols-4 container">
          {vehicles.map((v, i) => (
            <VehicleCard
              key={v.slug}
              vehicle={v}
              whatsapp={settings.whatsapp}
              priority={i < 2}
            />
          ))}
        </div>
        <p style={{ textAlign: "center", marginTop: 28, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/car-fleet-dehradun" className="ac-btn-primary">
            See full fleet
          </Link>
          <Link href="/car-rental-pricing-dehradun" className="ac-btn-secondary" style={{ color: "var(--pine)", borderColor: "var(--pine)" }}>
            Pricing guide
          </Link>
        </p>
      </section>

      <section className="ac-section alt">
        <div className="container" style={{ display: "grid", gap: 24 }}>
          <div className="promo-dark">
            <div className="promo-dark-copy">
              <h2>Save time with our rental desk</h2>
              <p>
                One call for self drive or chauffeur cars, bikes, scooty and Tempo — confirmed from
                the Dehradun garage before you travel.
              </p>
              <a className="rd-btn-signal" href={phoneHref(settings.phone)}>
                Book now
              </a>
            </div>
            <div className="promo-dark-media" style={{ backgroundImage: `url(${promoCar})` }} />
          </div>
          <div className="promo-photo" style={{ backgroundImage: `url(${promoSuv})` }}>
            <div className="promo-photo-copy">
              <h2>SUVs &amp; Innova for every journey</h2>
              <p style={{ margin: "0 0 18px", opacity: 0.88, lineHeight: 1.55 }}>
                Hill runs, family trips and airport transfers — ask for today&apos;s availability.
              </p>
              <Link className="rd-btn-outline" href="/suv-rental-dehradun">
                Browse SUVs
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="ac-section">
        <div className="ac-section-head">
          <span className="ac-section-badge">Pickup &amp; guides</span>
          <h2>Airport, station and trip notes</h2>
        </div>
        <div className="ac-grid cols-3 container">
          <Link href="/jolly-grant-airport-car-rental" className="ac-card">
            <h3>Jolly Grant Airport</h3>
            <p>Chauffeur pickup from DED to city, Mussoorie or Rishikesh.</p>
          </Link>
          <Link href="/car-rental-near-dehradun-railway-station" className="ac-card">
            <h3>Railway station</h3>
            <p>Car or Activa at the Dehradun railway exit when arranged.</p>
          </Link>
          <Link href="/car-rental-near-isbt-dehradun" className="ac-card">
            <h3>ISBT Dehradun</h3>
            <p>Car or Innova pickup after your Volvo or hill bus — pin on WhatsApp.</p>
          </Link>
          <Link href="/blog" className="ac-card">
            <h3>Travel &amp; rental guides</h3>
            <p>Documents, Mussoorie tips, Char Dham vehicles and more.</p>
          </Link>
          <Link href="/chauffeur-driven-car-rental-dehradun" className="ac-card">
            <h3>With driver</h3>
            <p>Outstation and local chauffeur cars from Dehradun.</p>
          </Link>
          <Link href="/self-drive-car-rental-dehradun" className="ac-card">
            <h3>Self drive</h3>
            <p>Documents, deposit and hill-ready cars explained.</p>
          </Link>
          <Link href="/three-wheeler-auto-rental-dehradun" className="ac-card">
            <h3>Auto &amp; e-rickshaw</h3>
            <p>Passenger auto, full-day city packages and electric rickshaw hire.</p>
          </Link>
          <Link href="/chota-hathi-mini-truck-rental-dehradun" className="ac-card">
            <h3>Chota Hathi</h3>
            <p>Mini truck and goods carrier booking for shifting and market loads.</p>
          </Link>
          <Link href="/how-to-book" className="ac-card">
            <h3>How to book</h3>
            <p>Call, WhatsApp or form — same desk, same number.</p>
          </Link>
        </div>
      </section>

      <section className="ac-section alt">
        <div className="ac-section-head">
          <span className="ac-section-badge">Uttarakhand</span>
          <h2>Dehradun desk · wider Uttarakhand deals</h2>
          <p className="ac-section-sub">
            Fleet rental is Dehradun-led. Taxi and route pages cover Mussoorie, Rishikesh, Haridwar,
            Nainital and Char Dham — call the same number for a clear quote.
          </p>
        </div>
        <div className="ac-grid cols-4 container">
          {UK_DEALS.map((d) => (
            <Link key={d.href} href={d.href} className="ac-card">
              <h3>{d.title}</h3>
              <p>{d.blurb}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="rd-section rd-section-dark">
        <div className="container">
          <span className="rd-tag rd-tag-light">Trust</span>
          <h2>A desk that answers the phone</h2>
          <div className="trust" style={{ marginTop: 28 }}>
            <span>{settings.fleetCount} vehicles listed</span>
            <span>{settings.yearsInBusiness}+ years on the hill roads</span>
            <span>Clock Tower, Dehradun</span>
            <span>24/7 airport & station pickup</span>
            <span>No fabricated star ratings</span>
          </div>
          <div className="lead-band-actions" style={{ marginTop: 28 }}>
            <a className="rd-btn-signal" href={phoneHref(settings.phone)}>
              Call for today&apos;s availability
            </a>
            <a className="rd-btn-outline" href={wa} target="_blank" rel="noopener noreferrer">
              WhatsApp the desk
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
