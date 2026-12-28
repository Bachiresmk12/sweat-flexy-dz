# SweatFlexy DZ

منصة تبادل عملة **Sweatcoin (SWEAT)** إلى رصيد الهاتف النقال في الجزائر (**فليكسي**: موبيليس، جيزي، أوريدو) بلغة **Node.js**.

A bilingual (Arabic RTL / English LTR) Node.js platform for exchanging **Sweatcoin (SWEAT)** into Algerian mobile credit (**Mobilis**, **Djezzy**, **Ooredoo**).

## Features
- **Live SWEAT Market Pricing**: Fetches live SWEAT/USD from CoinGecko with configurable USD/DZD rate and admin price override.
- **Exact Fee Calculation**: `+10 DZD` Flexy & transfer fee + `+$0.20` platform fee, starting from `100 DZD` minimum.
- **Google / Gmail Authentication**: Supports Google OAuth 2.0 (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`) and instant Gmail sign-in.
- **Admin Control Panel (`/admin.html`)**: Restricted to `ADMIN_EMAIL` (`lotfiesmk@gmail.com`) to view all accounts' transactions, approve/complete transfers, reject orders, and manage rates/fees.
- **Bilingual UI + QR Code**: Arabic & English interface with QR code and one-click copy for the receiver Sweat Wallet.

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with your Google OAuth credentials (optional) and ADMIN_EMAIL
npm start
```

Open `http://localhost:3000` (and `http://localhost:3000/admin.html` for the Admin Control Panel).
