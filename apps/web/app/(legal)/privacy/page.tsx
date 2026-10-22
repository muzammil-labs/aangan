import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy notice (draft)</h1>
      <p className="mt-4 text-muted-foreground">
        This draft will be replaced by a lawyer-reviewed notice before any real society uses Aangan.
      </p>
      <ul className="mt-6 list-disc space-y-2 pl-5">
        <li>Your society decides why your data is used; Aangan processes it on the society&apos;s behalf.</li>
        <li>We collect your name, contact details, flat, and what you do in the app (complaints, payments, notices).</li>
        <li>Your data is stored in India, never sold, and never used for ads.</li>
        <li>
          When you attach a photo to a complaint, a smaller copy without location data may be sent to Google&apos;s Gemini AI to
          suggest the category and description. Nothing else about you is sent, and you can change what it suggests.
        </li>
        <li>
          When you use Ask Aangan, your question and your society&apos;s information that you can already see in the app (such
          as notices, amenity rules and your own dues) are sent to Google&apos;s Gemini AI to write the answer. Questions and
          answers are not stored. Committee members who ask AI to draft a notice send their notes the same way.
        </li>
        <li>
          When a committee member asks for a suggested next step on a complaint, its title and description, and the names and
          roles of the society&apos;s staff, are sent to Google&apos;s Gemini AI. Your name, flat and contact details are not
          sent. The suggestion is kept so the committee can see how useful it was; a person decides what to do with it.
        </li>
        <li>
          When you pick a screenshot of your UPI payment to fill in the payment form, a smaller copy without location data is
          sent to Google&apos;s Gemini AI to read the reference number, amount, date and who was paid. It is not stored, and
          the AI is told not to return phone numbers, account numbers or your name. You check what it filled in, and the
          treasurer still confirms every payment against the bank.
        </li>
        <li>
          When you speak a complaint instead of typing it, the recording is sent to Google&apos;s Gemini AI to write down what
          you said and suggest a title, description and category. The recording is not stored, and is never kept after the
          answer comes back. You read and change the text before sending it.
        </li>
        <li>
          When the committee sends a staff member a link to fix your complaint, that person can see the complaint&apos;s title,
          description, flat and photos, but not your name, phone number or email.
        </li>
        <li>
          If you turn on notifications for a phone or computer, we keep the address your browser&apos;s push service gives us
          (Google, Mozilla, Apple or Microsoft) so we can send them. A notification carries only its title, a short line and
          a link into Aangan. Turning notifications off, or deleting your account, removes the address.
        </li>
        <li>
          If something breaks, a short technical note (the kind of error, the page address without anything after a question
          mark, and a reference code) may be sent to our error-monitoring service so we can fix it. It never contains your
          name, email, phone number, flat, payments or what you typed.
        </li>
        <li>
          Your society&apos;s committee (those who manage the society or its billing) can download everything the society
          holds in Aangan, including flats, members and their contact details, dues and payments, as spreadsheets. Each
          download is recorded.
        </li>
        <li>Only the cookies needed to keep you logged in are used, and no tracking or advertising ones; they are listed under <a href="/cookies" className="font-medium text-primary underline">Cookies</a>.</li>
        <li>You can ask to see, correct, download or delete your data at any time.</li>
      </ul>
    </main>
  );
}
