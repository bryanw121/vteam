import { APP_NAME } from './copy'

/**
 * Terms and Conditions and Privacy Policy, rendered by `components/legal/LegalDocument`
 * at the public routes /terms and /privacy (and linked from sign-up, login and Profile).
 *
 * Plain Markdown subset: `#`/`##` headings, paragraphs, `- ` bullets, tables and
 * `**bold**`. Text in escaped brackets (`\[fill in on publish\]`) is a placeholder
 * Bryan fills in before publishing; the renderer highlights it.
 *
 * When the Terms change materially, update the text and bump TERMS_VERSION.
 */

/**
 * Version of the Terms (and Privacy Policy) a new account agrees to. Email
 * sign-up sends it in the auth metadata; `handle_new_user` stores it on
 * `profiles.terms_version` with `terms_accepted_at`. Google sign-in can't send
 * metadata, so the trigger falls back to a copy of this value: bump both.
 */
export const TERMS_VERSION = '2026-12-12'

export const TERMS_MARKDOWN = String.raw`# ${APP_NAME} Terms and Conditions

Dec 12, 2026

## Agreement

By creating an account or using ${APP_NAME}, you agree to these Terms and to our Privacy Policy. If you don't agree, don't use ${APP_NAME}. ${APP_NAME} (the mobile apps and vteamvolleyball.com) is operated from Austin, Texas ("we", "us").

**Effective date:** Dec 12, 2026

## Eligibility and accounts

- You must be at least 13 years old. If you are under 18, a parent or guardian must agree to these Terms for you.
- Give accurate information, keep your password private, and tell us if your account is compromised. You're responsible for activity on your account.
- One person per account. Usernames that impersonate others or are offensive may be changed or removed.
- ${APP_NAME} is in beta. Features may change, break or be removed, and data may be reset in rare cases.

## Events and hosts

${APP_NAME} is a platform for finding and organizing volleyball events. We don't run, supervise or insure the events listed on it.

- **Hosts** are responsible for their events: accurate details, the venue and any permission to use it, capacity, and how they treat attendees. Hosts may approve, decline or remove attendees.
- **Players** should join games they mean to play and leave in the app if plans change. A spot you add for a friend (a +1 or a team spot) is your responsibility.
- **Clubs** are run by their owners, who decide who can join, what gets posted and how polls are used.
- **External listings** (open-play sessions from other organizers' public schedules) are shown for convenience. We don't control them and can't promise they're accurate; check with the organizer.

## Payments

${APP_NAME} is not a payment processor and never sees your card or bank details. Some games have a price. Depending on the host, you pay in one of two ways:

- **Through the host's online store.** A host can connect their own store (currently Squarespace) to ${APP_NAME}. When you pay, you check out on the host's store, under that store's terms and its payment processor's terms. ${APP_NAME} reads the order from the host's store to confirm your spot.
- **Directly to the host**, for example with Venmo, outside ${APP_NAME}.

The sale is between you and the host. The host sets the price, what a pass covers, and their own refund rules, and is responsible for refunds, taxes and the laws that apply to their sales. We're not a party to that sale, and we aren't responsible for it, for a host's store, or for a missed or disputed payment.

How paid games work in ${APP_NAME}:

- When you start paying, your spot is held for a short time. If payment doesn't arrive in that time, the hold ends and the spot opens up again.
- You're in the game once ${APP_NAME} confirms your payment. If a game fills before your payment is confirmed, you won't be added, and the host is expected to refund you.
- **Credits.** If you leave an open-play game early enough, or a host gives you one, you may get a credit for a spot in a later game from the same host or club. A credit is a spot, not money: it has no cash value, can't be transferred or exchanged for cash, and expires one year after it's given. We'll try to remind you before it expires, but you're responsible for using it in time.
- **Refund requests** you make in ${APP_NAME} are passed to the host, who decides them. Tournaments and leagues don't give credits; their refunds go through the organizer.
- **Hosts** who connect a store let ${APP_NAME} read its products, orders and refunds so it can match payments to players. Only connect a store you're allowed to manage, and keep your store's listings and refund rules consistent with what you post in ${APP_NAME}.

We may change, pause or remove payment features at any time.

## Assumption of risk

Volleyball is a physical sport, and injuries can happen. You take part in any event at your own risk and are responsible for judging whether an event, venue or group is safe and suitable for you. Meet people in public places, and use your own judgment when meeting someone you met through ${APP_NAME}.

## Acceptable use

Don't use ${APP_NAME} to:

- Harass, threaten, discriminate against or impersonate anyone
- Post content that is illegal, sexually explicit, hateful or violent, or that infringes someone else's rights
- Create fake events, spam, or mislead people about an event, price or venue
- Scrape, overload, reverse-engineer or get around the Service's security or limits
- Collect other users' personal information for purposes unrelated to playing volleyball

## Points, badges and cheers

Points, badges and cheers are for fun and recognition. They have no cash value, can't be sold or transferred, and we may change how they're earned, reset them or remove them at any time.

## Notifications

${APP_NAME} sends notifications about your games, clubs, chats and new games you may like. You can turn them off in the app or in your phone or browser settings. We can't promise a notification will arrive, or arrive on time, so don't rely on one alone for anything important, like a game's start time.

## Your content

You own what you post (profile, photos, messages, event details). You give us a non-exclusive, worldwide, royalty-free license to host, display and share it as needed to run the Service. This license ends when you delete the content or your account, except where others have already seen or copied it, or where we must keep it by law. You confirm you have the right to post it.

We may remove content or restrict features if we believe content breaks these Terms. You can report a user or content to us by email.

## Ending your account

You can delete your account at any time. We may suspend or close accounts that break these Terms, put others at risk, or create legal exposure for us, with notice when reasonable. The sections on payments, content license, disclaimers, liability and disputes survive after your account ends.

## Disclaimers

${APP_NAME} is provided "as is" and "as available", without warranties of any kind, including fitness for a particular purpose, accuracy of event listings, or uninterrupted service. We don't vet users, hosts, venues or events.

## Limitation of liability

To the fullest extent the law allows, we are not liable for indirect, incidental, special or consequential damages, or for injuries, losses or disputes arising from events, payments or interactions with other users. Our total liability for any claim about the Service is limited to the greater of what you paid us in the past 12 months or US$50. Some places don't allow these limits, so they may not fully apply to you.

You agree to cover our reasonable costs from claims caused by your content, your events, or your breaking these Terms.

## Governing law and disputes

These Terms are governed by the laws of the State of Texas, without regard to conflict-of-law rules. Disputes will be handled in the state or federal courts in Travis County, Texas, unless your local law gives you the right to bring a claim where you live. Please email us first; most issues can be solved informally.

## Apple and Google

If you got ${APP_NAME} from the App Store or Google Play, these Terms are between you and us, not Apple or Google, who have no responsibility for the app or its support. Apple is a third-party beneficiary of these Terms for iOS users.

## Changes

We may update these Terms. We'll change the effective date and, for material changes, notify you in the app or by email before they take effect. Continuing to use ${APP_NAME} after that means you accept the new Terms.

## Contact

**support@vteamvolleyball.com**
`

export const PRIVACY_MARKDOWN = String.raw`# ${APP_NAME} Privacy Policy

Dec 12, 2026

## About this policy

This Privacy Policy describes how ${APP_NAME} generally collects, uses and shares information. It covers the ${APP_NAME} mobile apps (iOS and Android) and the web app at vteamvolleyball.com (together, "${APP_NAME}" or "the Service").

${APP_NAME} is operated from Austin, Texas ("we", "us"). ${APP_NAME} is in beta, and our practices may change as the Service changes. This policy is a description of our practices, not a contract, and does not create rights for any third party. Your use of ${APP_NAME} is also governed by our Terms and Conditions, which control if the two conflict.

**Effective date:** Dec 12, 2026

## Information we collect

| What | Examples | Where it comes from |
| --- | --- | --- |
| Account details | First and last name, username, email, password (stored hashed by our auth provider) | You, at sign-up |
| Sign-in with Google or Apple | Name and email shared by that provider | Google or Apple, with your permission |
| Profile | Photo, bio, position, skill level, badges, points, home city, display settings | You and your activity |
| Games, clubs and tournaments | Games you host or join, how you got your spot (for example, you paid or a friend added you), waitlist and approval status, +1s and team spots you add, teams, club membership, poll votes, results | Your activity |
| Messages and social activity | Chats and photos sent in chat, reactions, game comments, club posts and polls, games you share, cheers, friends | You |
| Feedback | Bug reports and feature requests you submit | You |
| Payments for games | For a game paid through a host's store: the order number, the email on the order (or another email you give us to match it), the amount, what you bought, and whether it was paid, refunded or turned into a credit. Also your credits and refund requests. We never receive card or bank details | The host's store, and you |
| Host payment details | Prices, passes, a host's Venmo handle, and for a connected store its name, web address and an access key (kept encrypted) | Hosts |
| Settings | Notification and reminder choices, new-game alerts, saved filters, games you hide | You |
| Event locations | Venue address and map coordinates | Hosts |
| Approximate location | The city ${APP_NAME} covers that is nearest to you, worked out from your network's approximate location or, when you allow location, from your device's location; with your device's location, also how far each game is (see below) | Your device, automatically |
| Guest names | First and last name of a guest a member adds to an event (guests may not have a ${APP_NAME} account) | The member who adds them |
| Device and usage data | Platform (iOS, Android or web), type of device (phone or computer), operating system and browser, app version, push notification token or browser push subscription, a random device ID, when the app is open and the types of screens you use (for example "an event page", not which event), in-app actions (for example, tutorial steps viewed), notification preferences | Your device, automatically |
| Crash and error reports | Error details, device model, OS version, your account ID, and your IP address | Your device, via our crash reporter |

To show games near you, ${APP_NAME} works out the nearest city it covers from your network's approximate location. When you allow location (when you first open ${APP_NAME}, or by tapping "Use my location"), your device's location is used for the same purpose, and also, rounded to about a kilometre, to show how far each game is from you. That rounded location stays in the app's memory while it is open and is never stored or sent to us. Neither location is saved to your account or kept on our servers; only the chosen city is remembered on your device. Event addresses are entered by hosts. If you add an event to your calendar, ${APP_NAME} writes that event to your device calendar but does not read it. If you choose a profile photo, ${APP_NAME} accesses only the photo you pick.

${APP_NAME} is not a payment processor. When you pay for a game through a host's store, you check out on that store, and the store and its payment processor handle your card details under their own privacy policies. ${APP_NAME} then reads the order from the host's store (the details in the table above) to confirm your spot and track credits and refunds. Payments made directly to a host, for example in Venmo, happen outside ${APP_NAME}.

We may also receive other information you choose to give us, such as when you contact us.

**Third-party session listings.** ${APP_NAME} may show open-play sessions compiled from publicly available schedules published by other venues and organizers. These listings describe sessions, venues and times, not ${APP_NAME} users, and no ${APP_NAME} user data is sent to those sources. Listings are provided for convenience, may be incomplete or out of date, and are subject to the organizer's own terms and policies. Organizers who want a listing corrected or removed can contact us.

## How we use and share it

We may use information to operate, maintain and improve the Service and to develop new features; create and manage accounts; show and manage events; connect players with hosts; send notifications; communicate with you; understand how the Service is used; detect, prevent and respond to fraud, abuse, security issues and violations of our Terms; and comply with law.

**What is public.** ${APP_NAME} is a community app, so much of your activity is visible to other users and to anyone browsing without an account: your full name, username, profile photo, bio, position, skill level, badges, clubs, cheers you receive, and the games you join. Signed-in members can also see cheers you give. Game details are public too, including the venue address, the price and the host's Venmo handle. Names of guests added to an event are shown to signed-in members on that event. Profile and club photos are stored at links that anyone who has the link can open. Photos sent in chat are private to the people in that conversation. Messages are visible to the people in that conversation. Club posts, comments and poll votes may be visible to the club's members.

**Hosts.** When you join a host's game, the host and co-hosts can see how you got your spot. For a paid game they can also see whether and when you paid, the amount, your credits with them, and refund requests you send them. When you share a game with someone in ${APP_NAME}, they see that it came from you.

**Push notifications.** Notifications are delivered through Apple Push Notification service (iOS), Firebase Cloud Messaging (Android) and, on the web, your browser's push service. Notifications can include details shown on your lock screen, such as a chat sender's name and message, or a game's name, time and place.

**Service providers.** We use service providers to help operate ${APP_NAME}. They may process information on our behalf under their own terms, and currently include:

| Provider | What they do |
| --- | --- |
| Supabase | Database, authentication, file storage, server functions, sign-in and password-reset emails |
| Vercel | Hosts the web app |
| Expo (650 Industries) | App updates and push notification delivery |
| Apple and Google (Firebase) | Deliver push notifications to your device |
| Google Maps Platform | Venue search: what a host types to find a venue is sent to Google |
| Squarespace | Hosts' online stores: checkout for paid games, and the orders ${APP_NAME} reads to confirm spots |
| National Weather Service | Forecasts for a game's venue (only the venue's location is sent) |
| Sentry | Crash and error reporting |
| Google Cloud | Long-term usage totals (without account or device ids), and weekly database backups kept for 35 days |
| Google and Apple | Sign-in, if you choose it; app distribution |

These providers may process data in the United States and other countries.

**Other sharing.** We may disclose information when we believe in good faith it is reasonably necessary to comply with law or legal process; to enforce our Terms; to protect the rights, property or safety of ${APP_NAME}, our users or others; to investigate fraud or abuse; or in connection with a merger, sale, financing, reorganization or transfer of all or part of the Service. We may also share information that is aggregated or de-identified. As of the effective date, ${APP_NAME} does not sell personal information or use it for third-party advertising.

**Usage data.** We use it to see which parts of ${APP_NAME} get used and when it is busiest. Only ${APP_NAME} administrators can see it, including which account a session belongs to. It never includes what you type, which events or profiles you view, or your location, with one exception: the words you search for, which we keep for 90 days without your name or account so we can improve search, and which we only look at once several devices have searched the same thing. Detailed usage data is linked to your account or device for 180 days; after that we keep it without anything that identifies you or your device, along with hourly and daily totals.

**How long we keep it.** We generally keep information for as long as your account is open and as long as we consider reasonably necessary for the purposes above. After an account is deleted, we take reasonable steps to delete or de-identify personal information within a reasonable time, but we may keep information as needed to comply with law, resolve disputes, prevent abuse, enforce our Terms, or where it remains in backups, logs or providers' systems. Content others have copied or that appears in their conversations may remain visible.

**Legal bases (EEA and UK visitors).** We process your data to provide the Service you signed up for (contract), to keep it secure and fix crashes (legitimate interests), and to send push notifications (your consent, which you can withdraw in settings).

## Your choices and rights

- **Edit your profile** in the app.
- **Turn off push notifications** in the app or your phone's settings.
- **Delete your account** in the app (Profile > Account settings > Delete account), or by emailing us. Instructions: vteamvolleyball.com/delete-account.
- **Request access to your data** by emailing us. We may need to verify your identity, and will respond as required by applicable law.

Depending on where you live, you may have additional rights under applicable law, such as to correct your data or appeal a decision about your request. Where those laws apply, email us to make a request. Some rights are subject to exceptions and limits under those laws.

## Children

You must be 13 or older to use ${APP_NAME}. We do not knowingly collect information from children under 13. If we learn that we have, we will take steps to delete it. If you believe a child under 13 has an account, please contact us.

## Security

We use measures designed to help protect information, such as encryption in transit and database access rules. No method of transmission or storage is completely secure, and we cannot guarantee the security of any information. You use the Service at your own risk, and you are responsible for keeping your password safe.

## Do Not Track

${APP_NAME} doesn't track you across other websites or apps, and we don't respond to browser Do Not Track signals.

## Changes to this policy

We may update this policy from time to time. We'll post the updated version with a new effective date, and may also notify you in the app or by email where required by law. Continuing to use ${APP_NAME} after an update means the updated policy applies.

## Contact

Questions or requests: **privacy@vteamvolleyball.com**.
`

/** Public page Google Play links to: how to delete an account, in the app or by email (/delete-account). */
export const DELETE_ACCOUNT_MARKDOWN = String.raw`# Delete your ${APP_NAME} account

## In the app

- Open ${APP_NAME} and sign in.
- Go to **Profile > Account settings > Delete account**.
- If you signed in more than 10 minutes ago, confirm it's you with your password or an emailed code.
- Check what will happen to your clubs, tournaments and events, type DELETE, and tap **Delete my account**.

Your account is deleted right away.

## By email

If you can't sign in, email **privacy@vteamvolleyball.com** from the address on your account and ask us to delete it. We'll confirm by email when it's done.

## What happens to your data

- Your profile, photos, messages, comments, the games you joined, settings and push notification tokens are deleted.
- Cheers you gave stay with the people who received them, without your name.
- Records of payments for games may be kept, as hosts need them for their own records and refunds, and as the law requires.
- Clubs you created go to another owner of the club if there is one. Otherwise they are deleted, with their group chat, posts and tournaments (finished ones too).
- Tournaments you created go to an owner of their club if there is one. Otherwise they are deleted.
- Upcoming events you host go to your co-host if you have one. Otherwise they are cancelled, and players who joined are notified.
- Past events you hosted stay for the people who played, without your name.

Some information may remain for a limited time in backups and logs, or where we must keep it by law, as described in our Privacy Policy.
`
