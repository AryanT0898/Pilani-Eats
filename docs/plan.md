# Pilani Eats: build plan

## Context
You want a campus food delivery website for BITS Pilani, based on your friend's PDF and the three videos. The target is 3 am on 29 Dec (outer limit about 6 am): **a real web link that works on phones and laptops, with all four roles and the live map.** It starts with made-up restaurants. Real shops, menus and QR codes come later from the admin and owner screens, with no code changes.

The project folder holds only `pilani-eats-video-notes.md`. Nothing is built yet.

## What you decided
| Topic | Decision |
|---|---|
| Payment | UPI straight to the shop, or cash. No Razorpay |
| UPI on phone | "Pay ₹X" button + QR with the amount filled in + the shop's own QR photo as backup |
| UPI check | Student enters the UPI reference number; the shop checks its UPI app, then accepts |
| QR for now | Your QR and UPI ID on every sample shop. Each shop gets its own later |
| Refunds | Shop sends the money back; the site shows "Refund due" until it is marked done |
| Login | Google. Students: BITS emails only. Owners and riders: any Google email that has been added |
| Phone number | Not asked at login. **No order without a phone number in the profile.** Shown to the shop and the assigned rider |
| Riders | Each restaurant adds its own and assigns orders |
| Delivery fee | Each shop sets its fee and minimum order (samples: ₹20 and ₹100) |
| Drop point | Hostel/campus list + room or landmark + adjustable pin |
| Look | Warm and bold: cream, tomato red, turmeric |

**My assumptions, correct me if wrong**
- Student emails end in `@pilani.bits-pilani.ac.in`.
- You are the admin, using your own Gmail.
- One cart = one restaurant (as in the PDF).
- A shop has 5 minutes to accept, or the order cancels itself (as in the PDF).

## What each person gets
- **Student:** restaurant list with search, veg filter and open/closed; menus with photos, sold-out badges and ratings; cart; checkout; live order page with map, call button and delivery PIN; past orders, saved kitchens, saved addresses, help, food ratings.
- **Restaurant owner:** looping sound on new orders, accept/reject, UPI reference to check, status buttons, menu editing with photos, sold out, pause 15 minutes, fee and QR settings, riders, assigning, daily cash per rider, refunds due.
- **Rider:** only their assigned orders, customer phone and address, call button, live location sharing, PIN entry, "cash collected".
- **Admin (you):** add restaurants and owners by email, set QR codes, see all orders, help tickets, refunds due, daily totals per shop.

## How it is built
The PDF's rules stay, but I would use fewer parts. Its design needs a website, a separate server, a database, Redis and a job queue. For about 15 shops, that is too much to set up and look after tonight.

| PDF | This plan | Why |
|---|---|---|
| Next.js + separate Fastify server | One Next.js (TypeScript, Tailwind) app | One thing to run and put online |
| PostgreSQL | PostgreSQL on Supabase | Same database, hosted free |
| Phone OTP | Google sign-in through Supabase | Your choice |
| Redis for rider location | Supabase Realtime, one private channel per order | Location is never saved to the database, as the PDF requires |
| BullMQ 5-minute timer | A database job that runs every minute | No extra server |
| Razorpay webhook | Shop confirms the payment | Your choice |
| R2/S3 photos | Supabase Storage | Same account |

**Kept from the PDF:** money stored in paise and calculated only on the server; item name and price copied into each order; one-step status changes so nothing happens twice; double-tap protection; hidden rather than deleted menu items; `ORD-1042` style IDs; no public choice of role.

### Order flow
```
Cash: PLACED ----------------------------------+
UPI:  AWAITING_PAYMENT -> (ref entered) PLACED-+-> ACCEPTED -> PREPARING
      -> OUT_FOR_DELIVERY (rider assigned) -> DELIVERED (PIN)
Ends early: REJECTED, CANCELLED, EXPIRED. If UPI was claimed: refund = DUE -> DONE
```
The shop's 5 minutes start when the order reaches PLACED. If the shop finds no payment, it rejects with "payment not received" and no refund is created.

### Live map
1. The rider opens the assigned order and allows location. `watchPosition` gives the position, sent about every 5 seconds.
2. It goes to that order's private channel. Only that student, that shop and that rider can join. (The videos sent it to everyone.)
3. The student's Leaflet map moves the scooter smoothly and shows the hostel pin, distance and "updated 5 s ago". After 20 seconds of silence it says the location is out of date.
4. Sharing stops at delivery.

**Limit:** a website stops sending location if the rider locks the phone or switches app. The rider page keeps the screen awake where the phone allows it, and warns the rider. The line on the map is straight, not a road route.

### Main files
- `supabase/migrations/*.sql`: tables, access rules, and functions such as `place_order`, `submit_upi_ref`, `owner_set_status`, `assign_rider`, `complete_with_pin`, `mark_refunded`, `expire_orders`
- `src/app/(student)`, `src/app/owner`, `src/app/rider`, `src/app/admin`: the four areas
- `src/components/LiveMap.tsx`, `src/lib/order-state.ts`, `src/lib/upi.ts`, `src/lib/money.ts`
- `supabase/seed.sql`: 5 sample restaurants and campus locations

Main tables: `profiles`, `staff_invites`, `vendors`, `menu_items`, `campus_locations`, `addresses`, `orders`, `order_items`, `order_secrets` (PIN), `payments`, `ratings`, `saved_kitchens`, `support_tickets`.

### Safety
- Access rules on every table: a student sees only their orders, a shop only its own, a rider only assigned ones.
- The database checks the BITS email rule and the phone number rule, not just the screen.
- The PIN is shown only to the student and locks after 5 wrong tries.
- Secret keys stay out of GitHub, and the repository is private.

## Build order
I expect about 2-3 hours of my own work including testing. The rest depends on account setup, your feedback and any fixes, so I stop at each checkpoint to show you and ask questions.

| # | Step | Checkpoint with you |
|---|---|---|
| 1 | Install Node.js, start the project, design the look | You approve the home page look |
| 2 | Accounts: Supabase, Google Cloud, GitHub, Vercel | You sign up; I tell you each click |
| 3 | Database, access rules, login and roles, first online version | You log in on your phone |
| 4 | **Early map test**: two devices, one moving pin | You walk around and watch it move |
| 5 | Student side: restaurants, menu, cart, phone check, checkout, UPI and cash | You place an order |
| 6 | Owner side: alerts, accept, statuses, menu, riders, QR | You accept it |
| 7 | Rider side, live map in real orders, PIN | You deliver it |
| 8 | Admin side, refunds, ratings, help, saved kitchens | You add a shop |
| 9 | Full testing, fixes, final version online | Full run on real phones |

**If time runs short, cut in this order:** saved kitchens, admin daily totals, help tickets, ratings. Login, ordering, owner, rider and live map are not cut.

**Not tonight:** real shop QR codes and menus, notifications while the site is closed (owners keep the page open), road routes, own web address, app store apps.

## What I need from you
1. Create the four free accounts yourself. **Never paste passwords into this chat.** I will show you where secret keys go.
2. Your UPI ID and QR photo at step 5.
3. Check my list of hostels and their map pins. I will draft it from public map data, and it may contain mistakes.
4. Two phones, or a phone and a laptop, for map tests. Also one BITS email and two other Google accounts to try the student, owner and rider roles.

Approving this plan also approves:
- downloading Node.js from nodejs.org into your user folder (no admin password) and the free code packages the project uses
- creating the project files in `Desktop/Pilani Eats Project`
- uploading the code to your **private** GitHub repository and putting the demo online on Vercel

I will ask separately before anything costs money.

## Things to know
- **Demo, not launch.** Vercel's free plan is for non-commercial use, and free Supabase projects can pause when unused. I will confirm the current limits before a real launch.
- The UPI button can be blocked by some UPI apps, especially for personal UPI IDs. The QR and a "copy UPI ID" button stay as backup.
- During the demo, anyone who reaches the payment page can see your UPI ID and could really pay you. Use tiny amounts and tell testers it is a demo.
- BITS may block outside apps on its Google accounts. We test this at step 3. If it is blocked, I will come back to you with options.
- Before real orders: permission from each shop, their own QR codes, a privacy policy (you will hold phone numbers), and a check of campus and food rules.

## How I will check it works
- **Automatic tests:** totals, fees and minimum order; every allowed and forbidden status change; orders refused without a phone number or BITS email; double-tap creates one order; wrong PIN lockout; 5-minute expiry; refunds.
- **Privacy tests:** as a second student, shop and rider, try to read someone else's order, phone number, PIN and live location. All must fail.
- **Full run in the browser** with student, owner, rider and admin open together, for one cash and one UPI order, at phone and laptop sizes. Test accounts are made by a script; the site itself has no test login.
- **Real phones on the live link:** Google login, order, sound alert, walking map test, PIN.
