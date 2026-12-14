import BookingWidget from "@/app/booking/booking-widget";

export default async function EmbedBookingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <main style={{ width: "100%", maxWidth: 1120, margin: "0 auto", padding: 12 }}>
    <BookingWidget slug={slug} embedded />
  </main>;
}
