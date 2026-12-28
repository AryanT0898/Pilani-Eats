import type { Metadata } from "next";
import { Card, H2, Page } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy | Pilani Eats" };

export default function PrivacyPage() {
  return (
    <Page title="Privacy" narrow>
      <Card className="grid gap-3">
        <p>Pilani Eats is a student project for ordering food on the BITS Pilani campus. It is a demo. Last updated 28 December 2026.</p>
        <H2>What we keep</H2>
        <ul className="grid list-disc gap-2 pl-5">
          <li>Your name and email address, which Google shares when you sign in. We never see your Google password.</li>
          <li>The mobile number and delivery addresses you enter.</li>
          <li>Your orders, UPI reference numbers, ratings, saved kitchens and help messages. Payments happen in your own UPI app or in Razorpay&apos;s window, so we never see your UPI PIN, card or bank details.</li>
        </ul>
        <H2>Who sees it</H2>
        <ul className="grid list-disc gap-2 pl-5">
          <li>The restaurant you order from and its rider see your name, mobile number, delivery spot and order.</li>
          <li>The site admin can see orders, contact details and help messages.</li>
          <li>We don&apos;t sell your data or use it for ads.</li>
        </ul>
        <H2>Rider location</H2>
        <p>While an order is on the way, the rider&apos;s live location is shown to that student, the restaurant and the site admin. We don&apos;t save it.</p>
        <H2>Services we use</H2>
        <p>Google handles sign-in, Supabase stores the data, Vercel runs the website and OpenStreetMap supplies the map pictures. If you choose Razorpay, it handles the payment and receives your name, email and mobile number. Your browser keeps you signed in and remembers your cart.</p>
        <H2>Questions or deleting your data</H2>
        <p>Sign in, open Profile and send a message under Help and support. You can ask us to correct or delete your data there.</p>
      </Card>
    </Page>
  );
}
