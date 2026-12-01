import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SEED_VEHICLES } from "@/data/vehicles";
import { getAllVehicles, getVehicleBySlug, effectivePrice } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { breadcrumbSchema, productOfferSchema } from "@/lib/schema-org";
import { CATEGORY_HUB_PATH, CATEGORY_LABELS, formatInr, phoneHref, SITE_URL, whatsappHref } from "@/lib/constants";
import BookingForm from "@/components/BookingForm";
import JsonLd from "@/components/JsonLd";
import VehicleCard from "@/components/VehicleCard";
import ServiceGallery from "@/components/ServiceGallery";
import { IMAGE_DISCLAIMER, vehicleImageAlt } from "@/data/vehicle-images";
import { absoluteMediaUrl, mediaUrl } from "@/lib/media-url";

export const revalidate = 60;

export async function generateStaticParams() {
  const rows = await getAllVehicles();
  const slugs = rows.length ? rows.map((v) => v.slug) : SEED_VEHICLES.map((v) => v.slug);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const v = await getVehicleBySlug(params.slug);
  if (!v) return {};
  const title = `Rent ${v.name} in Dehradun | ${formatInr(v.pricePerDay)}/day | Arora Cars`;
  const description = v.description;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/rent/${v.slug}` },
    openGraph: { title, description, images: [absoluteMediaUrl(v.image)] },
  };
}

export default async function VehiclePage({ params }: { params: { slug: string } }) {
  const vehicle = await getVehicleBySlug(params.slug);
  if (!vehicle) notFound();
  const settings = await getSettings();
  const price = effectivePrice(vehicle);
  const related = (await getAllVehicles())
    .filter((x) => x.category === vehicle.category && x.slug !== vehicle.slug)
    .slice(0, 4);
  const hubPath = CATEGORY_HUB_PATH[vehicle.category] || "/car-fleet-dehradun";
  const crumbs = [
    { name: "Home", path: "/" },
    { name: CATEGORY_LABELS[vehicle.category] || "Fleet", path: hubPath },
    { name: vehicle.name, path: `/rent/${vehicle.slug}` },
  ];

  const primaryAlt = vehicleImageAlt({ name: vehicle.name, category: vehicle.category });
  const vehicleGallery = (() => {
    const seen = new Set<string>();
    const out: { src: string; alt: string }[] = [];
    const push = (src: string, alt: string) => {
      if (!src || seen.has(src)) return;
      seen.add(src);
      out.push({ src, alt: alt || primaryAlt });
    };
    push(vehicle.image, primaryAlt);
    for (const m of vehicle.media || []) {
      push(m.url, m.alt || m.title || primaryAlt);
    }
    return out;
  })();

  return (
    <main>
      <JsonLd
        data={[
          // Product/Offer only on PDPs — full CarRental LocalBusiness stays on home + category hubs
          // to avoid repeating the same org entity on every /rent/* URL.
          breadcrumbSchema(crumbs),
          productOfferSchema({
            name: vehicle.name,
            description: vehicle.description,
            image: vehicle.image,
            slug: vehicle.slug,
            pricePerDay: price,
            availability: vehicle.availability,
          }),
        ]}
      />
      <nav className="ac-bc container">
        <Link href="/">Home</Link>
        <span className="ac-bc-sep">/</span>
        <Link href={hubPath}>{CATEGORY_LABELS[vehicle.category] || "Fleet"}</Link>
        <span className="ac-bc-sep">/</span>
        <span>{vehicle.name}</span>
      </nav>

      {vehicleGallery.length > 1 ? (
        <ServiceGallery
          images={vehicleGallery}
          title={`${vehicle.name} photos`}
          subtitle={IMAGE_DISCLAIMER}
          previewCount={Math.min(7, vehicleGallery.length)}
        />
      ) : null}

      <section className="ac-section">
        <div className="container pp">
          <div>
            {vehicleGallery.length <= 1 ? (
              <>
                <div className="pp-gallery">
                  {(() => {
                    const imgSrc = mediaUrl(vehicle.image);
                    const useNext =
                      (imgSrc.startsWith("/") && !imgSrc.startsWith("//") && !imgSrc.startsWith("/uploads/")) ||
                      imgSrc.startsWith("https://");
                    return useNext ? (
                      <Image
                        src={imgSrc}
                        alt={primaryAlt}
                        width={960}
                        height={600}
                        sizes="(max-width: 900px) 100vw, 640px"
                        quality={72}
                        priority
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgSrc}
                        alt={primaryAlt}
                        width={960}
                        height={600}
                        fetchPriority="high"
                        decoding="async"
                      />
                    );
                  })()}
                </div>
                <p className="ai-note">{IMAGE_DISCLAIMER}</p>
              </>
            ) : null}
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: 36, margin: "22px 0 10px" }}>
              {vehicle.name} on rent in Dehradun
            </h1>
            <p>{vehicle.description}</p>
            <p style={{ fontSize: 14 }}>
              Category hub:{" "}
              <Link href={hubPath}>{CATEGORY_LABELS[vehicle.category] || "Fleet"} rental in Dehradun</Link>
              . Starting rate is shown on the right — fuel, extra km and peak dates can change the final
              payable; confirm on call or WhatsApp before you pay an advance.
            </p>
            <h2>Rental terms</h2>
            <p>
              <strong>Fuel:</strong> {vehicle.fuelPolicy}
            </p>
            <p>
              <strong>Km limit:</strong> {vehicle.kmLimit}
            </p>
            <p>
              <strong>Deposit:</strong> {formatInr(vehicle.deposit)} (refundable after inspection)
            </p>
            <h2>How to book</h2>
            <ol style={{ paddingLeft: 18, lineHeight: 1.55 }}>
              <li>Check the starting ₹/day (and ₹/km if listed) on this page.</li>
              <li>Call or WhatsApp with dates and pickup point — or send the form on the right.</li>
              <li>We confirm the unit, deposit and any outstation rules before advance.</li>
            </ol>
          </div>
          <aside className="pp-pricebox">
            <div className="big">{formatInr(price)}</div>
            <div>/day onward</div>
            {vehicle.pricePerKm > 0 && <p>Extra: {formatInr(vehicle.pricePerKm)}/km</p>}
            {vehicle.pricePerHour > 0 && <p>Hourly: {formatInr(vehicle.pricePerHour)}</p>}
            <div className="pp-meta">
              <div>
                <strong>Seats</strong>
                {vehicle.seats}
              </div>
              <div>
                <strong>Fuel</strong>
                {vehicle.fuel}
              </div>
              <div>
                <strong>Gearbox</strong>
                {vehicle.transmission}
              </div>
              <div>
                <strong>Mileage</strong>
                {vehicle.mileage}
              </div>
              <div>
                <strong>Drive</strong>
                {vehicle.driveType.replace("_", " ")}
              </div>
              <div>
                <strong>Status</strong>
                {vehicle.availability}
              </div>
            </div>
            <div className="ac-hero-actions" style={{ justifyContent: "stretch", marginBottom: 16 }}>
              <a className="ac-btn-primary" href={phoneHref(settings.phone)}>
                Call
              </a>
              <a
                className="ac-btn-secondary ac-btn-wa"
                href={whatsappHref(settings.whatsapp, `Hi Arora Cars, I want to book ${vehicle.name}.`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
            </div>
            <BookingForm
              vehicleSlug={vehicle.slug}
              vehicleName={vehicle.name}
              whatsapp={settings.whatsapp}
            />
          </aside>
        </div>
      </section>

      {related.length > 0 && (
        <section className="ac-section alt">
          <div className="ac-section-head">
            <h2>Similar vehicles</h2>
          </div>
          <div className="ac-grid cols-4 container">
            {related.map((v) => (
              <VehicleCard key={v.slug} vehicle={v} whatsapp={settings.whatsapp} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
