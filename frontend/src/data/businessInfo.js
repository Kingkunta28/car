/** Verified public details used across the website and kept language-neutral. */
export const businessInfo = Object.freeze({
  location: "Abeid Amani Karume International Airport, Zanzibar",
  // Exactly as the Google Business Profile reads, so map links open the business listing.
  mapsQuery: "Mambo Car Hire, Abeid Amani Karume International Airport, Zanzibar",
  // Shown as dialled locally; links use the international form so visitors abroad can call too.
  phone: "0774 646 165",
  phoneInternational: "+255 774 646 165",
  whatsapp: "255774646165",
  supportEmail: "support@mambocarhire.com",
  bookingEmail: "booking@mambocarhire.com",
  // As the Google Business Profile shows: open 24 hours, Monday to Sunday.
  // Used by the footer, the Contact page and the AutoRental structured data.
  openingHours: Object.freeze({
    days: Object.freeze(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
    opens: "00:00",
    closes: "23:59",
  }),
});

export function getBusinessInfo(site) {
  const businessName = site?.business_name?.trim() || "Mambo Car Hire";
  const address = businessInfo.location;
  const phone = businessInfo.phone;
  const whatsappNumber = businessInfo.whatsapp;
  const supportEmail = businessInfo.supportEmail;
  const bookingEmail = businessInfo.bookingEmail;
  const encodedAddress = encodeURIComponent(businessInfo.mapsQuery);

  return {
    businessName,
    location: address,
    address,
    phone,
    phoneInternational: businessInfo.phoneInternational,
    phoneHref: `tel:${businessInfo.phoneInternational.replace(/[^\d+]/g, "")}`,
    whatsappNumber,
    whatsappDisplay: phone,
    email: supportEmail,
    supportEmail,
    bookingEmail,
    emails: [supportEmail, bookingEmail],
    googleMapsUrl: `https://maps.google.com/?q=${encodedAddress}`,
    googleMapsEmbedUrl: `https://maps.google.com/maps?q=${encodedAddress}&z=13&output=embed`,
    // The Contact page has no social links configured, so do not invent any.
    socialLinks: {},
  };
}
