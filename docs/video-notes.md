# Pilani Eats: notes from the 3 tutorial videos

Series: "Build Food Delivery Website with Realtime Map Live Tracking" by VIRTUAL CODE (Hindi, about 30 hours). His site is called "Vingo".

- V1 = https://youtu.be/uS4j1ylx7TI (11h 39m): setup, login, shops, menus, home page
- V2 = https://youtu.be/TQlj_BubhsY (11h 29m): cart, checkout map, orders, delivery assignment, tracking map
- V3 = https://youtu.be/nzTB__YP0Us (7h 1m): delivery OTP, search, Razorpay, real-time updates, live tracking, ratings, deployment

**How these notes were made:** from the videos' auto-generated Hindi transcripts, not by watching the picture. The project overview and the live tracking map sections were read in full. The other sections were read in condensed form or by searching for the technical parts, so styling and small on-screen code details are not covered. Anything marked **[Claude]** is my comment, not something he taught.

---

## 1. The big picture

**Three kinds of account:** user (customer), owner (shop), deliveryBoy (rider).

**Life of an order**
1. Customer sees shops in their city, adds food to the cart, drops a pin on the map, and pays online or picks cash on delivery.
2. Shop owner sees the order instantly and moves it: pending -> preparing -> out of delivery.
3. "Out of delivery" alerts free riders within 5 km. The first to accept gets it.
4. Customer and rider both see a live map.
5. Rider taps "Mark as Delivered". The customer is emailed an OTP and the rider types it in. Only then is the order delivered.

**Tools he uses**

| Job | Tool | In plain words |
|---|---|---|
| Screens | React + Tailwind-style classes | What people see and tap |
| Shared memory in the browser | Redux Toolkit | Remembers user, cart, orders and location across pages |
| Server | Node.js + Express | Applies the rules and talks to the database |
| Database | MongoDB Atlas + Mongoose | Stores users, shops, items, orders |
| Login | JWT in a cookie, bcrypt, Firebase | Keeps people signed in, scrambles passwords, Google sign-in |
| Photos | Multer -> Cloudinary | Food and shop pictures |
| Map | Leaflet / React-Leaflet + OpenStreetMap | Draws the map |
| Address <-> coordinates | Geoapify | Turns a pin into an address and back |
| Instant updates | Socket.io | Server can push news without a page refresh |
| Payments | Razorpay | UPI and cards |
| Email | Nodemailer + Gmail app password | OTP emails |
| Hosting | GitHub + Render | Puts it on the internet |

The video description says "Google Maps", but what he builds uses Leaflet and OpenStreetMap.

---

## 2. LIVE TRACKING MAP (the important part)

Watch: map drawing [V2 10:26:40](https://www.youtube.com/watch?v=TQlj_BubhsY&t=37600s), customer's page [V2 10:54:10](https://www.youtube.com/watch?v=TQlj_BubhsY&t=39250s), making it live [V3 4:34:37](https://www.youtube.com/watch?v=nzTB__YP0Us&t=16477s).

### The idea
The customer's pin never moves, so **only the rider's location has to be live**.

```
Rider's phone              Server                       Customer's phone
watchPosition()  --emit--> "updateLocation"
                           saves it in the database
                           --emit--> "updateDeliveryLocation" --> marker moves
```

### Step A: draw the map (one shared component, DeliveryBoyTracking)
- It receives two points: rider location and customer location.
- `MapContainer` is the frame, centred on the rider. `TileLayer` is the map picture (OpenStreetMap).
- Two `Marker`s with custom icons: scooter for the rider, house for the customer (`L.icon`, size 40x40, anchor 20,40). Each has a `Popup` label.
- `Polyline` draws a blue line between the two points.
- Leaflet's CSS file must be imported or the map looks broken.
- The rider page and the customer's Track Order page reuse this same component.

### Step B: customer's Track Order page
- The address is `/track-order/:orderId`. It fetches the order by ID, including the assigned rider.
- One order can include several shops, so it shows **one map per shop**, each with its own rider.
- No rider yet: "not assigned yet". Delivered: shows "Delivered" and no map.
- At this stage the map only changed on refresh.

### Step C: make it live
1. **Rider's page:** `navigator.geolocation.watchPosition` runs each time the rider moves, with `enableHighAccuracy: true` (uses GPS). It emits `updateLocation` with latitude, longitude and userId. On leaving the page he calls `clearWatch`.
2. **Server (socket.js):** listens for `updateLocation`, saves the location, sets the rider online, then emits `updateDeliveryLocation` with deliveryBoyId, latitude, longitude.
3. **Customer's page:** listens for that event and keeps a `liveLocations` list by rider ID. The map uses the live location if there is one, otherwise the saved one.
4. **Rider's own map:** keeps its own location in page state so it moves too.

### Mistakes he hit
- **Order of numbers:** MongoDB stores `[longitude, latitude]`, Leaflet wants `[latitude, longitude]`. Mixing them puts the marker in the wrong place.
- **Location 0,0** is the Atlantic Ocean. It is the default before a real location arrives.
- Starting the rider location as an empty object `{}` crashed the map. Starting with `null` and falling back to the saved location fixed it.
- Reading `.lat` before a location exists crashed the page. `?.` fixed it.

### How he tested on one laptop
Two browsers, then Chrome DevTools -> More tools -> Sensors -> Location -> Other, and typed new coordinates.

### What I would improve [Claude]
1. **Privacy:** he uses `io.emit`, which sends every rider's location to **everyone connected**. Use one Socket.io room per order so only that customer gets it.
2. **Trust:** the server believes whatever userId the browser sends. It should take identity from the login cookie, for `identity` as well as `updateLocation`.
3. **Straight line, not a road route:** the Polyline ignores roads and gives no arrival time. A routing service can add both later.
4. **Phone must stay open:** a web page generally stops sending location when the rider locks the phone or switches app. This is the biggest real-world risk. Test it early; a small rider app may eventually be needed.
5. **HTTPS is required** for location on a real site (localhost is exempt).
6. **Send less often**, for example every 3-5 seconds, to save battery and server load.
7. **Show "last updated 20 s ago"** so a frozen marker is not mistaken for a live one.
8. Map tiles: OpenStreetMap's public tiles are not meant for heavy commercial traffic. Plan for a tile provider if the site grows.

---

## 3. Checkout map (choosing where to deliver)
[V2 1:33:46](https://www.youtube.com/watch?v=TQlj_BubhsY&t=5626s)

- Starts at the browser's current location, and Geoapify **reverse geocoding** turns it into an address.
- The pin is **draggable**. On `dragend` he reads the new coordinates, updates the address and re-centres the map (`useMap().setView`).
- Typing an address and searching uses **forward geocoding** to move the pin.
- A "use my current location" button returns to the start.
- Delivery fee: free above Rs 500, otherwise Rs 40.

**[Claude]** Hostel rooms are not well described by map addresses. A dropdown (hostel/bhawan + room or landmark) with preset pins would suit BITS Pilani better than a free-text address.

---

## 4. Orders and riders

### Order structure [V2 1:14:23](https://www.youtube.com/watch?v=TQlj_BubhsY&t=4463s)
- **Order:** customer, payment method (cod/online), delivery address (text, lat, lng), total, and a list of **shopOrders**.
- **shopOrder:** shop, owner, items, subtotal, status, assigned rider, delivery OTP and expiry, deliveredAt.
- A mixed cart (pizza from one shop, burger from another) is split by shop on the server, so each owner sees only their part and each part gets its own rider.

### Finding a rider [V2 6:50:40](https://www.youtube.com/watch?v=TQlj_BubhsY&t=24640s)
1. Owner sets "out of delivery".
2. Find deliveryBoy users within **5000 metres of the delivery address**. This uses MongoDB `$near` and needs a `2dsphere` index on location.
3. Remove riders already on another delivery.
4. Create a **DeliveryAssignment** with status `broadcasted` and the list of riders told.
5. First rider to accept: status becomes `assigned`, and the rider is saved on the shopOrder. Others get "expired".
6. A rider with an active delivery cannot accept a second one.
7. Nobody free: the status still changes, with a "no delivery boys available" message.

**[Claude]**
- Two riders tapping at the same moment could both pass his check. Do the check and the update as one database step.
- He looks for riders only when the food is ready to leave, so it may sit waiting. Alerting them during "preparing" is better.
- 5 km covers the whole campus, so distance barely matters there. "Online and free" matters more.

### Delivery OTP [V3 0:01:12](https://www.youtube.com/watch?v=nzTB__YP0Us&t=72s)
Random code, saved on the shopOrder, emailed to the customer, valid 5 minutes. Correct code -> delivered, and the assignment is removed.

**[Claude]** Show the OTP on the customer's Track Order page too. Email can be slow or land in spam.

---

## 5. Real-time updates (Socket.io)
[V3 2:54:11](https://www.youtube.com/watch?v=nzTB__YP0Us&t=10451s)

Normal websites answer only when asked. Socket.io keeps a line open so the server can speak first.

- On login the browser connects and sends `identity`. The server saves that user's `socketId` and `isOnline: true`, and clears the socketId on disconnect.
- To message one person: `io.to(socketId).emit(...)`.

| Event | From -> to | Purpose |
|---|---|---|
| identity | browser -> server | "This connection is me" |
| newOrder | server -> owner | New order appears |
| update-status | server -> customer | Preparing / out of delivery |
| newAssignment | server -> free riders | Delivery available |
| updateLocation | rider -> server | Rider moved |
| updateDeliveryLocation | server -> everyone | Move the marker |

- Turn listeners off (`socket.off`) when leaving a page.
- He left the "Delivered" status update as homework: it still needs a refresh.

Event names are taken from speech, so exact spelling may differ.

---

## 6. Payments (Razorpay)
[V3 1:48:59](https://www.youtube.com/watch?v=nzTB__YP0Us&t=6539s)

1. Razorpay account in **test mode** -> key ID and key secret, kept in `.env`.
2. Online order: the server creates a Razorpay order (amount in **paise**, so rupees x 100) and saves our order with `payment: false`.
3. The browser opens the Razorpay window (script added in index.html).
4. After payment, the browser sends back the payment ID.
5. The server asks Razorpay whether it is `captured`. If so, `payment: true` and the owner is notified.

**[Claude]** His check is not enough for real money. It should also verify Razorpay's **signature**, and check that the amount and order match, otherwise an old payment ID could be reused. A **webhook** is needed for people who pay and then close the tab. He covers neither.

---

## 7. Login and accounts
[V1 0:46:13](https://www.youtube.com/watch?v=uS4j1ylx7TI&t=2773s)

- **Sign up:** name, email, password (6+ characters), mobile, role. Password is hashed with bcrypt.
- **Stay signed in:** a 7-day JWT in a cookie. A middleware (`isAuth`) reads it on each request.
- **Forgot password:** email -> OTP (5 minutes) -> new password.
- **Google sign-in:** Firebase popup, then the server finds or creates the user. Sign-up also needs mobile and role.
- Home page shows a different dashboard for each role.

**[Claude]** Anyone can sign up as owner or rider in his version. Pilani Eats should approve those. You could also limit customers to BITS email addresses.

---

## 8. Shops, menus, home page
[V1 6:00:21](https://www.youtube.com/watch?v=uS4j1ylx7TI&t=21621s)

- **Shop:** name, image, owner, city, state, address, items. **Item:** name, image, category, price, veg/non-veg, rating.
- **Photo path:** browser -> Multer saves it briefly -> Cloudinary -> only the link goes in the database.
- **Location:** browser coordinates -> Geoapify -> city name. Only shops in the same city are shown.
- **Home page:** scrolling categories, shops, food cards, category filter, search by name or category within the city.
- **Cart** lives in Redux. Adding the same item again raises its quantity.
- **Ratings:** 1-5 stars after delivery. New average = (old average x old count + new rating) / new count.
- **Rider page:** today's deliveries as an hourly chart, and earnings at Rs 50 per delivery.

**[Claude]**
- He pays riders Rs 50 but charges Rs 40 or nothing for delivery, so each delivery loses money unless shops pay commission. Decide this before launch.
- City matching is unnecessary for one campus. Show all Pilani shops with "open now" hours instead. He has no shop opening hours or sold-out switch.

---

## 9. Putting it online
[V3 6:39:22](https://www.youtube.com/watch?v=nzTB__YP0Us&t=23962s)

1. Push to a **private** GitHub repository. `.gitignore` keeps `.env` out. An empty `public` folder needs a `.gitkeep` file.
2. Render **Web Service** for the backend, **Static Site** for the frontend, with environment variables added in each.
3. Replace localhost addresses with live ones on both sides (server URL and CORS).
4. Cookies: `secure: true`, `sameSite: "none"`.
5. Add a rewrite rule `/*` -> `/index.html`, or refreshing an inner page fails.
6. Add the live domain to Firebase's authorised domains.

His builds failed several times because file names in imports had the wrong capital letters.

---

## 10. Suggested build order for Pilani Eats [Claude]
1. Accounts and roles
2. Shops and menus
3. Cart and checkout with a campus location picker, cash on delivery only
4. Owner order screen with statuses
5. Rider accepts and delivers with OTP
6. Socket.io updates
7. **Live tracking map**, tested on real phones on campus
8. Razorpay with full verification
9. Ratings, search, rider earnings, launch

The map comes at step 7 because it needs orders, riders and sockets first. A small stand-alone test (one phone sending its location, one laptop showing it) can be done much earlier to remove the worry.

## 11. Decisions to make before building
- Who delivers: your own riders, or the shops' staff?
- Which shops first, and will they use a phone or tablet for orders?
- Delivery fee, rider pay, shop commission?
- BITS students only, or anyone in Pilani?
- Website only, or a rider app later?
