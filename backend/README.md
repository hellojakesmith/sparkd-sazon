# Nutra Vida Backend API

Production-ready Node.js Express API with MongoDB for the Nutra Vida nutrition tracking application.

## Features

- ✅ JWT Authentication with refresh tokens
- ✅ Multi-tenant architecture
- ✅ MongoDB with Mongoose ODM
- ✅ Input validation
- ✅ Security headers (Helmet)
- ✅ CORS configuration
- ✅ Error handling
- ✅ Request logging
- ✅ Compression

## Prerequisites

- Node.js (v16 or higher)
- MongoDB (v5 or higher)

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file:
```bash
cp .env.example .env
```

3. Update `.env` with your configuration:
```env
NODE_ENV=development
PORT=8000
MONGODB_URI=mongodb://localhost:27017/get-sparkd
JWT_SECRET=your-secret-key-here
CORS_ORIGIN=http://localhost:5173
```

## Running the Server

Development mode (with auto-reload):
```bash
npm run dev
```

Production mode:
```bash
npm start
```

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login user
- `GET /api/v1/auth/me` - Get current user (protected)
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout user (protected)

### Profile
- `GET /api/v1/profile` - Get user profile (protected)
- `POST /api/v1/profile` - Create/update profile (protected)
- `DELETE /api/v1/profile` - Delete profile (protected)

### Meals
- `GET /api/v1/meals` - Get all meals (protected)
- `POST /api/v1/meals` - Create meal (protected)
- `PUT /api/v1/meals/:id` - Update meal (protected)
- `DELETE /api/v1/meals/:id` - Delete meal (protected)

### Workouts
- `GET /api/v1/workouts/programs` - Get visible workout programs for current user (protected)
- `GET /api/v1/workouts/programs/:stripe_product_id/image` - Public program image from GridFS
- `POST /api/v1/workouts/programs/:stripe_product_id/image` - Internal upload of a program image to GridFS (requires `x-internal-api-key`)

## Project Structure

```
backend/
├── src/
│   ├── config/          # Configuration files
│   ├── controllers/     # Route controllers
│   ├── middleware/      # Custom middleware
│   ├── models/          # Database models
│   ├── routes/          # API routes
│   ├── services/        # Business logic
│   └── server.js        # Server entry point
├── .env.example         # Environment variables template
├── .gitignore
├── package.json
└── README.md
```

## Security Features

- Password hashing with bcrypt
- JWT token authentication
- HTTP security headers
- Input validation and sanitization
- Multi-tenant data isolation

## Environment Variables

See `.env.example` for all available configuration options.

## License

MIT
