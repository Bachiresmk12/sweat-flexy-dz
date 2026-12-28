# SweatFlexy DZ

منصة تبادل عملة **Sweatcoin (SWEAT)** إلى رصيد الهاتف النقال في الجزائر (**فليكسي**: موبيليس، جيزي، أوريدو) بلغة **Node.js**.

A bilingual (Arabic RTL / English LTR) Node.js platform for exchanging **Sweatcoin (SWEAT)** into Algerian mobile credit (**Mobilis**, **Djezzy**, **Ooredoo**).

## Features
- **Live SWEAT Market Pricing**: Fetches live SWEAT/USD from CoinGecko with configurable USD/DZD rate and admin price override.
- **Exact Fee Calculation**: `+10 DZD` Flexy & transfer fee + `+$0.20` platform fee, starting from `100 DZD` minimum.
- **Real Google OAuth 2.0 Authentication**: Users and admin sign in securely with real Google / Gmail accounts via Passport Google OAuth 2.0.
- **Admin Control Panel (`/admin.html`)**: Restricted to the configured `ADMIN_EMAIL` / `ADMIN_EMAIL_HASH` to view all accounts' transactions, approve/complete transfers, reject orders, and manage rates/fees.
- **Bilingual UI + QR Code**: Arabic & English interface with QR code and one-click copy for the receiver Sweat Wallet.

## Setup & Real Google OAuth Configuration

1. Install dependencies and create `.env`:
```bash
npm install
cp .env.example .env
```

2. Create OAuth 2.0 credentials in [Google Cloud Console](https://console.cloud.google.com/apis/credentials):
   - Application type: **Web application**
   - Authorized redirect URI (local): `http://localhost:3000/auth/google/callback`
   - Authorized redirect URI (production): `https://your-domain.com/auth/google/callback`

3. Set these values in `.env`:
```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback
ADMIN_EMAIL=your_admin_gmail@gmail.com
```

4. Start the server:
```bash
npm start
```

Open `http://localhost:3000` (and `http://localhost:3000/admin.html` for the Admin Control Panel).
