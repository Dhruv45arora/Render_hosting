"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADDRESS_LINE, CATEGORY_HUBS, phoneHref } from "@/lib/constants";
import { isWave1PartnerPath } from "@/data/wave1-pages";

export default function Footer({ phone, email }: { phone: string; email: string }) {
  const display = `+91-${phone.replace(/\D/g, "").slice(-10)}`;
  const partnerHub = isWave1PartnerPath(usePathname() || "");
  return (
    <footer className="ac-footer">
      <div className="container ac-footer-grid">
        <div>
          <div className="ac-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo192.png" alt="" className="ac-logo-mark" width={40} height={40} />
            <span className="ac-logo-text">
              ARORA<span>CARS</span>
            </span>
          </div>
          <p>
            {partnerHub
              ? "This city page is a quote for local rental partners. The cars, prices, and Clock Tower garage belong to Dehradun bookings only."
              : "Vehicle rental in Dehradun — self-drive and chauffeur cars, bikes, Activa/scooty, SUVs, Tempo Travellers, autos and Chota Hathi. Serving Mussoorie, Rishikesh, Haridwar and Char Dham."}
          </p>
          <p style={{ marginTop: 10 }}>{partnerHub ? `Dehradun desk: ${ADDRESS_LINE}` : ADDRESS_LINE}</p>
          <a href={phoneHref(phone)} style={{ color: "var(--signal)", fontWeight: 700, marginTop: 12, display: "inline-block", textDecoration: "none" }}>
            {display}
          </a>
          <p style={{ marginTop: 8 }}>{email}</p>
        </div>
        {!partnerHub && (
        <div>
          <h4>Rent</h4>
          {CATEGORY_HUBS.map((c) => (
            <Link key={c.slug} href={`/${c.slug}`}>
              {c.label}
            </Link>
          ))}
          <Link href="/car-fleet-dehradun">Full fleet</Link>
          <Link href="/car-rental-pricing-dehradun">Pricing</Link>
          <Link href="/taxi">Taxi (Uttarakhand)</Link>
        </div>
        )}
        {!partnerHub && (
        <div>
          <h4>Routes & pickup</h4>
          <Link href="/car-rental-dehradun-to-mussoorie">Dehradun → Mussoorie (rental)</Link>
          <Link href="/dehradun-to-mussoorie-taxi">Dehradun → Mussoorie (taxi)</Link>
          <Link href="/car-rental-dehradun-to-rishikesh">Dehradun → Rishikesh</Link>
          <Link href="/dehradun-airport-taxi">Jolly Grant airport taxi</Link>
          <Link href="/jolly-grant-airport-car-rental">Airport car rental</Link>
          <Link href="/car-rental-char-dham-yatra">Char Dham car</Link>
          <Link href="/tempo-traveller-char-dham-yatra">Char Dham Tempo</Link>
          <Link href="/char-dham-taxi-service-from-dehradun">Char Dham taxi</Link>
        </div>
        )}
        <div>
          <h4>Help</h4>
          <Link href="/how-to-book">How to book</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/contact-book-now">Contact</Link>
          <Link href="/attach-your-car" className="ac-footer-partner">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 13l2-5a2 2 0 012-1h10a2 2 0 012 1l2 5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5 13h14v4H5z" strokeLinejoin="round" />
              <circle cx="7.5" cy="17.5" r="1.5" />
              <circle cx="16.5" cy="17.5" r="1.5" />
            </svg>
            Give your car on rent
          </Link>
          {!partnerHub && (
            <>
              <Link href="/documents-required-self-drive">Documents</Link>
              <Link href="/blog">Guides</Link>
              <Link href="/terms-and-conditions">Terms</Link>
              <Link href="/privacy-policy">Privacy</Link>
              <Link href="/cancellation-policy">Cancellation</Link>
              <Link href="/about-us">About</Link>
            </>
          )}
        </div>
      </div>
      <div className="ac-footer-bottom">
        © {new Date().getFullYear()} Arora Cars, {ADDRESS_LINE}.
        {partnerHub
          ? " Dehradun fleet photos are not the vehicles for this city."
          : " Fleet card photos are illustrative reference images — confirm the exact unit on WhatsApp when you book."}
      </div>
    </footer>
  );
}
