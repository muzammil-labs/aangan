import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy notice" };

/** Where questions and complaints about personal data go (set PRIVACY_EMAIL on the site; read at build time). */
const GRIEVANCE_EMAIL = (process.env.PRIVACY_EMAIL ?? "").trim();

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
        <li>
          Your data is kept in a database in India (Mumbai). Some of the services listed below process it outside India. It is
          never sold, and never used for ads.
        </li>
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
          holds in Aangan, including flats, members with their names, emails and contact numbers, dues and payments, complaints, polls and how each flat voted, as spreadsheets. Each
          download is recorded.
        </li>
        <li>Only the cookies needed to keep you logged in are used, and no tracking or advertising ones; they are listed under <a href="/cookies" className="font-medium text-primary underline">Cookies</a>.</li>
        <li>You can ask to see, correct, download or delete your data at any time.</li>
      </ul>

      <h2 className="mt-10 text-lg font-semibold">Who handles your data for us</h2>
      <p className="mt-2 text-muted-foreground">Each service gets only what it needs to do its job.</p>
      <ul className="mt-4 list-disc space-y-2 pl-5">
        <li><strong>Supabase:</strong> the database, sign-in and stored photos and documents.</li>
        <li><strong>Netlify:</strong> runs the website.</li>
        <li><strong>Resend:</strong> sends login codes and notification emails (your email address and the message).</li>
        <li><strong>Google:</strong> sign-in with Google, if you choose it; Gemini AI for the features described above.</li>
        <li><strong>Your browser&apos;s push service</strong> (Google, Mozilla, Apple or Microsoft): delivers notifications, if you turn them on.</li>
        <li><strong>Sentry:</strong> error reports without personal details, if error monitoring is switched on.</li>
        <li><strong>GitHub:</strong> keeps the nightly backups, encrypted before they leave our database.</li>
      </ul>

      <h2 className="mt-10 text-lg font-semibold">Your choices and rights</h2>
      <ul className="mt-4 list-disc space-y-2 pl-5">
        <li>See and download what Aangan holds about you: Account, then Download my data.</li>
        <li>Correct your name and language: Account. Your society&apos;s committee corrects flat details.</li>
        <li>Delete your account: Account, then Delete your account. Records your society must keep, such as receipts, stay without your name.</li>
        <li>Choose which emails and notifications you get: Account.</li>
        <li>
          Questions or complaints about your data:{" "}
          {GRIEVANCE_EMAIL ? (
            <a href={`mailto:${GRIEVANCE_EMAIL}`} className="font-medium text-primary underline">{GRIEVANCE_EMAIL}</a>
          ) : (
            "ask your society's committee, who will pass it to us"
          )}
          . We reply within 7 days.
        </li>
      </ul>
    </main>
  );
}
