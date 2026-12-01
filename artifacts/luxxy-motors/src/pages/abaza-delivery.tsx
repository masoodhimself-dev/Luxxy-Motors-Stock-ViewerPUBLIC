import { EnquiryForm } from '@/components/enquiry-form';
import { AbazaFormBand } from '@/components/website-templates/abaza-form-band';
import NotFound from "./not-found";
import { Link } from "wouter";
import { AbazaPageTitle } from "@/components/website-templates/abaza-assets";
import { DeliveryEstimator } from "@/components/delivery-estimator";
import { useDealerSettings } from "@/lib/dealer-settings-context";
import { getEnquiryHref } from "@/lib/cta-helpers";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function AbazaDelivery() {
  const { settings, publicEnquiriesEnabled } = useDealerSettings();
  usePageMeta({
    title: "Vehicle delivery | " + settings.identity.name,
    description: "Ask about delivery for your chosen vehicle and postcode.",
  });
  if (
    settings.presentation?.websiteTemplate !== "abaza" ||
    !settings.delivery?.enabled
  )
    return <NotFound />;
  return (
    <div className="az-service">
      <AbazaPageTitle kind="delivery" title="Vehicle delivery" />
      <section className="az-content az-delivery">
        <h2>Delivery from {settings.identity.name}</h2>
        <p>
          {settings.delivery?.description ||
            "Contact our team with your postcode and chosen car for delivery availability and a quote."}
        </p>
        {settings.deliveryPricing?.enabled && (
          <DeliveryEstimator
            expanded
            customerEnquiries={publicEnquiriesEnabled}
          />
        )}
        <Link
          className="az-button"
          href={
            publicEnquiriesEnabled
              ? getEnquiryHref(
                  "general",
                  undefined,
                  "Could you confirm delivery availability and cost for my postcode?",
                )
              : "/contact"
          }
        >
          Ask about delivery
        </Link>
      </section>{publicEnquiriesEnabled && <AbazaFormBand title="Delivery enquiry"><EnquiryForm embedded initialMessage="Could you confirm delivery availability for my postcode?"/></AbazaFormBand>}
    </div>
  );
}
