import type { Faq } from "@/data/pages";
import RichText from "@/components/RichText";

export default function FaqList({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  return (
    <div className="ac-faq">
      {faqs.map((f) => (
        <details key={f.q} className="ac-faq-item">
          <summary>{f.q}</summary>
          <RichText text={f.a} as="p" />
        </details>
      ))}
    </div>
  );
}
