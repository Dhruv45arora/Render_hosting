import type { LandingGalleryImage } from "./pages";

/**
 * Premium service-hub galleries (7+ each).
 * Paths are existing site assets under /images — illustrative model-family /
 * route-context references, not photos of a reserved unit.
 */

const F = "/images/fleet";
const C = "/images/categories";
const D = "/images/destinations";

export const SERVICE_GALLERY_SLUGS = [
  "bike-rental-dehradun",
  "car-rental-dehradun",
  "taxi",
  "taxi-service-in-dehradun",
  "tempo-traveller-rental-dehradun",
] as const;

export type ServiceGallerySlug = (typeof SERVICE_GALLERY_SLUGS)[number];

export const SERVICE_GALLERIES: Record<ServiceGallerySlug, LandingGalleryImage[]> = {
  "bike-rental-dehradun": [
    {
      src: `${F}/bike-bullet-classic.jpg`,
      alt: "Royal Enfield classic motorcycle available for bike rental in Dehradun",
    },
    {
      src: `${F}/bike-adventure.jpg`,
      alt: "Adventure motorcycle suited to Uttarakhand hill and forest roads",
    },
    {
      src: `${F}/scooty-activa.jpg`,
      alt: "Activa-class scooty for city sightseeing from the Dehradun desk",
    },
    {
      src: `${F}/bike-interceptor.jpg`,
      alt: "Premium twin motorcycle for longer touring from Dehradun",
    },
    {
      src: `${F}/bike-pulsar-sport.jpg`,
      alt: "Sport commuter bike options on the Arora Cars two-wheeler list",
    },
    {
      src: `${F}/bike-naked-orange.jpg`,
      alt: "Naked sports bike style available for experienced riders",
    },
    {
      src: `${F}/bike-commuter.jpg`,
      alt: "Everyday commuter motorcycle for local Dehradun use",
    },
    {
      src: `${C}/bike-dehradun.jpg`,
      alt: "Bike rental category reference for Dehradun self-drive hire",
    },
    {
      src: `${D}/mussoorie-hills.jpg`,
      alt: "Mussoorie hill road — popular corridor for Dehradun bike day trips",
    },
  ],

  "car-rental-dehradun": [
    {
      src: `${F}/sedan-premium.jpg`,
      alt: "Premium sedan for car rental in Dehradun — self drive or with driver",
    },
    {
      src: `${F}/sedan-white.jpg`,
      alt: "Sedan car on rent in Dehradun for airport and outstation runs",
    },
    {
      src: `${F}/suv-compact-white.jpg`,
      alt: "Compact SUV rental suited to Mussoorie and hill climbs",
    },
    {
      src: `${F}/hatchback-silver.jpg`,
      alt: "Hatchback car rental in Dehradun for city and light hill trips",
    },
    {
      src: `${F}/mpv-innova-silver.jpg`,
      alt: "Innova-class MPV for family car hire from Dehradun",
    },
    {
      src: `${F}/suv-fortuner-white.jpg`,
      alt: "Full-size SUV option for leisure and hill-station travel",
    },
    {
      src: `${F}/luxury-sedan-black.jpg`,
      alt: "Luxury sedan exterior reference for chauffeur and special hire",
    },
    {
      src: `${F}/hatchback-tall.jpg`,
      alt: "Tall hatchback / crossover style available on the Dehradun fleet list",
    },
    {
      src: `${D}/mussoorie-hills.jpg`,
      alt: "Uttarakhand mountain road — typical car rental day-trip scenery from Dehradun",
    },
  ],

  "taxi": [
    {
      src: `${F}/sedan-premium.jpg`,
      alt: "Professional sedan used for chauffeur taxi enquiries from Dehradun",
    },
    {
      src: `${F}/sedan-white.jpg`,
      alt: "Sedan taxi option for local and outstation transfers",
    },
    {
      src: `${F}/suv-compact-white.jpg`,
      alt: "SUV taxi class for hill transfers and luggage-heavy trips",
    },
    {
      src: `${F}/mpv-innova-silver.jpg`,
      alt: "Innova-class MPV for family taxi and airport group pickups",
    },
    {
      src: `${F}/suv-scorpio-black.jpg`,
      alt: "SUV taxi suited to outstation Uttarakhand journeys",
    },
    {
      src: `${F}/luxury-sedan-black.jpg`,
      alt: "Premium chauffeur sedan reference for executive taxi quotes",
    },
    {
      src: `${D}/mussoorie-hills.jpg`,
      alt: "Scenic Mussoorie corridor — common outstation taxi route from Dehradun",
    },
    {
      src: `${D}/rishikesh-ghat.jpg`,
      alt: "Rishikesh arrival context for Dehradun–Rishikesh taxi transfers",
    },
    {
      src: `${C}/sedan-dehradun.jpg`,
      alt: "Sedan category reference for Arora Cars taxi desk quotes",
    },
  ],

  "taxi-service-in-dehradun": [
    {
      src: `${F}/sedan-premium.jpg`,
      alt: "Dehradun taxi desk — premium sedan chauffeur reference",
    },
    {
      src: `${F}/sedan-white.jpg`,
      alt: "Local Dehradun sedan taxi for hotel and station transfers",
    },
    {
      src: `${F}/suv-compact-white.jpg`,
      alt: "SUV taxi from Dehradun for Mussoorie and hill drops",
    },
    {
      src: `${F}/mpv-innova-silver.jpg`,
      alt: "Family MPV taxi for Jolly Grant airport pickups",
    },
    {
      src: `${F}/suv-scorpio-black.jpg`,
      alt: "Outstation SUV taxi class from the Dehradun desk",
    },
    {
      src: `${D}/mussoorie-hills.jpg`,
      alt: "Dehradun to Mussoorie hill road — frequent taxi corridor",
    },
    {
      src: `${D}/haridwar-ghat.jpg`,
      alt: "Haridwar transfer context for Dehradun outstation taxi",
    },
    {
      src: `${C}/suv-dehradun.jpg`,
      alt: "SUV category reference for Dehradun taxi enquiries",
    },
  ],

  "tempo-traveller-rental-dehradun": [
    {
      src: `${F}/tempo-traveller-white.jpg`,
      alt: "Tempo Traveller exterior — group van rental with driver from Dehradun",
    },
    {
      src: `${F}/tempo-urbania.jpg`,
      alt: "Force Urbania premium group van available on the Tempo list",
    },
    {
      src: `${C}/tempo-dehradun.jpg`,
      alt: "Tempo Traveller category reference for 9 to 26 seater hire in Dehradun",
    },
    {
      src: `${D}/chardham-temple.jpg`,
      alt: "Char Dham group travel context — Tempo packages planned from Dehradun",
    },
    {
      src: `${D}/mussoorie-hills.jpg`,
      alt: "Mountain group travel corridor often covered by Tempo Traveller hire",
    },
    {
      src: `${D}/rishikesh-ghat.jpg`,
      alt: "Rishikesh group drop context for Dehradun Tempo Traveller bookings",
    },
    {
      src: `${D}/haridwar-ghat.jpg`,
      alt: "Haridwar group transfer atmosphere for Tempo Traveller itineraries",
    },
  ],
};

/** Deduplicate by src while preserving first alt; keep order. */
function uniqueBySrc(images: LandingGalleryImage[]): LandingGalleryImage[] {
  const seen = new Set<string>();
  const out: LandingGalleryImage[] = [];
  for (const img of images) {
    if (!img?.src || seen.has(img.src)) continue;
    seen.add(img.src);
    out.push(img);
  }
  return out;
}

/**
 * Prefer page.gallery when it already has 7+ unique images; otherwise use hub preset.
 * Merges page-specific extras after the preset without dropping below 7 on hubs.
 */
export function resolveServiceGallery(
  slug: string,
  pageGallery?: LandingGalleryImage[] | null
): LandingGalleryImage[] {
  const preset = SERVICE_GALLERIES[slug as ServiceGallerySlug];
  const page = uniqueBySrc(pageGallery || []);

  if (!preset) {
    return page;
  }

  if (page.length >= 7) {
    return page;
  }

  return uniqueBySrc([...preset, ...page]);
}

export function isMajorServiceGallerySlug(slug: string): slug is ServiceGallerySlug {
  return (SERVICE_GALLERY_SLUGS as readonly string[]).includes(slug);
}
