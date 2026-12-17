# Primo Grooming

Create a Mobile PWA Booking App & Admin Dashboard connected to Supabase.

Supabase Details:

- Project URL: https://yzhkemedbnaozsxfycog.supabase.co

- Default Tenant ID: 146862d5-6af1-49a2-bee8-524fd5a02e84

- Default Tenant Slug: gentlemen

1. CLIENT BOOKING VIEW (Main Page):

- Header displaying shop name ('Gentlemen's Barber Sofia') fetched from `tenants` table.

- Display services list from `services` table with duration and price (in BGN).

- Display barbers list from `staff` table.

- Booking form collecting date, time, client_name, client_phone, service_id, and staff_id.

- On submit, insert new appointment into `appointments` table with status 'confirmed'.

2. BARBER ADMIN DASHBOARD (Route '/admin'):

- Header with shop name, date picker (defaults to Today), and barber filter dropdown ("Всички бръснари" / specific barber).

- Chronological list of appointments for selected date & barber showing: start_time, client_name, client_phone (clickable `tel:` link), service name, price, staff name, and status badge.

- Action buttons on each card to update `status` in Supabase to 'completed' or 'canceled'.

3. UI & STYLING:

- Clean, modern, high-contrast mobile-first dark UI.

- Floating toggle button in header to switch between Client View and '/admin'.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://primo-grooming.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/89844dcc-ffbb-4fab-a73c-24fe30e4e540).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
