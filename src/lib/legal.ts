// Default compliance & legal page content; owner can customize every page in Studio → Pages & Legal.

export type LegalKey = "legalPrivacy" | "legalTerms" | "legalAbout" | "legalDmca" | "legalContact";

export const DEFAULT_CONTACT_EMAIL = "loopgramchannel@gmail.com";

export const LEGAL_META: Record<
  LegalKey,
  {
    path: "/privacy" | "/terms" | "/about" | "/dmca" | "/contact";
    label: string;
    title: string;
    description: string;
  }
> = {
  legalPrivacy: {
    path: "/privacy",
    label: "Privacy Policy",
    title: "Privacy Policy — LoopgramChannel",
    description: "How LoopgramChannel handles data, cookies, advertising, and visitor analytics.",
  },
  legalTerms: {
    path: "/terms",
    label: "Terms of Service",
    title: "Terms of Service — LoopgramChannel",
    description: "Terms and conditions for using LoopgramChannel.",
  },
  legalAbout: {
    path: "/about",
    label: "About Us",
    title: "About Us — LoopgramChannel",
    description: "Learn about LoopgramChannel, our mission, and how to contact our team.",
  },
  legalDmca: {
    path: "/dmca",
    label: "DMCA & Copyright",
    title: "DMCA & Copyright Policy — LoopgramChannel",
    description: "How to submit a copyright takedown notice to LoopgramChannel.",
  },
  legalContact: {
    path: "/contact",
    label: "Contact Us",
    title: "Contact Us — LoopgramChannel",
    description:
      "Get in touch with the LoopgramChannel team for support, advertising, feedback, or copyright inquiries.",
  },
};

export const LEGAL_KEYS: readonly LegalKey[] = [
  "legalPrivacy",
  "legalTerms",
  "legalAbout",
  "legalDmca",
  "legalContact",
];

export const DEFAULT_LEGAL: Record<LegalKey, string> = {
  legalPrivacy: `Last updated: December 2026

LoopgramChannel respects your privacy. This Privacy Policy explains what information is collected when you visit loopgramchannel.com and how it is used.

## Advertising & ExoClick
We display third-party advertising provided by ExoClick. ExoClick and its advertising partners may use cookies and collect technical data to deliver and measure advertisements, subject to your advertising consent and privacy choices. Read ExoClick's privacy policy at https://www.exoclick.com/privacy-policy/.
You can change your advertising choice using Cookie preferences on this site.

## Visitor Analytics
We use LoopgramChannel visitor analytics to understand how the site is used. Our analytics uses no cookies, stores nothing on your device, doesn't keep IP addresses, and doesn't identify visitors.
It records the pages visited, where visitors came from, their country, browser, operating system and device type, how long they stay, how fast pages load, errors, and clicks. Detailed data is kept for 90 days and daily summaries for a year.
We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn't identify you.

## Hosting Cookie
Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.

## Other Services & Local Storage
- Account Sign-In: If you sign in, Firebase Authentication stores session credentials in your browser to keep you signed in.
- Video Embeds & Media: Embedded YouTube videos (youtube-nocookie.com / youtube.com) and Cloudflare-hosted media may collect technical playback data according to their own privacy policies.
- Search & Security: Search queries are processed by Algolia, and anti-bot checks may use Cloudflare Turnstile.
- Watch History: Your recently watched videos are stored locally in your browser (localStorage) and are not sent to our servers.

## Contact Us
If you have questions about this Privacy Policy, email us at loopgramchannel@gmail.com.`,

  legalTerms: `Last updated: December 2026

By accessing or using LoopgramChannel (loopgramchannel.com), you agree to be bound by these Terms of Service.

## Use of the Service
You may browse and watch content on LoopgramChannel for personal, non-commercial use. You agree not to misuse the platform, attempt unauthorized access, scrape data, or interfere with normal site operations.

## Content & Third-Party Links
LoopgramChannel curates and publishes video posts, shorts, and links to third-party platforms such as YouTube. All trademarks, logos, and third-party media remain the property of their respective owners.

## Disclaimers
The service is provided "as is" without warranties of any kind. We may update, modify, or discontinue any part of the site at any time without prior notice.

## Contact
For questions regarding these Terms, contact loopgramchannel@gmail.com.`,

  legalAbout: `Welcome to LoopgramChannel — your destination for trending Shorts, entertaining clips, music highlights, gaming moments, and curated video posts.

## Our Mission
We aim to make discovering short-form and long-form videos fast, clean, and enjoyable on both mobile and desktop devices.

## Editorial & Curation
Every post featured on LoopgramChannel is selected and managed by our editorial team through Loopgram Studio.

## Contact & Advertising
For general inquiries, creator collaborations, or advertising opportunities, reach us at loopgramchannel@gmail.com.`,

  legalDmca: `LoopgramChannel respects the intellectual property rights of others and complies with the Digital Millennium Copyright Act (DMCA).

## Submitting a Takedown Notice
If you believe that content hosted or linked on LoopgramChannel infringes your copyright, please send a written notice to our designated copyright agent at loopgramchannel@gmail.com containing:
- Your name, organization (if any), and contact email address.
- Identification of the copyrighted work claimed to have been infringed.
- The exact URL(s) on loopgramchannel.com where the material appears.
- A statement that you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law.
- A statement, under penalty of perjury, that the information in your notice is accurate and that you are the copyright owner or authorized to act on their behalf.

## Response Time
We review all valid takedown requests promptly and remove or disable access to infringing material as required by law.`,

  legalContact: `We welcome questions, feedback, creator inquiries, and business requests at LoopgramChannel.

## Official Email
Reach our editorial and support team directly at loopgramchannel@gmail.com.

## Response Time
We review all messages and aim to respond within 24 to 48 business hours.

## How We Can Help
- General Feedback & Suggestions: Share ideas for new topics, playlists, or site improvements.
- Advertising & Sponsorships: Inquire about brand partnerships and ad placements on loopgramchannel.com.
- Technical Support: Report broken videos, playback issues, or page errors (please include the page link).
- Copyright & DMCA Requests: Send formal takedown notices with the exact URL and proof of ownership, or review our DMCA policy at /dmca.

## Publisher Information
LoopgramChannel is an independent digital media and video curation platform operated by the LoopgramChannel editorial team.`,
};

export function resolveLegalText(saved: string | undefined | null, key: LegalKey): string {
  const trimmed = typeof saved === "string" ? saved.trim() : "";
  return trimmed.length > 0 ? trimmed : DEFAULT_LEGAL[key];
}
