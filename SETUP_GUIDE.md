# Nutra Vida - Complete Setup Guide

This guide will help you set up both the frontend and backend for the Nutra Vida nutrition tracking application.

## Prerequisites

- **Node.js** (v16 or higher) - [Download](https://nodejs.org/)
- **MongoDB** (v5 or higher) - [Download](https://www.mongodb.com/try/download/community)
- **npm** or **pnpm** (comes with Node.js)

## Backend Setup

### 1. Navigate to Backend Directory
```bash
cd backend
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Start MongoDB

**macOS (with Homebrew):**
```bash
brew services start mongodb-community
```

**Linux:**
```bash
sudo systemctl start mongod
```

**Windows:**
- MongoDB should start automatically if installed as a service
- Or run: `mongod` in a separate terminal

**Verify MongoDB is running:**
```bash
mongosh
# You should see the MongoDB shell if it's running
```

### 4. Environment Configuration

The `.env` file has already been created with development settings:
- Server runs on `http://localhost:8000`
- MongoDB URI: `mongodb://localhost:27017/get-sparkd`
- JWT secrets are set (change these in production!)
- CORS configured for `http://localhost:5173`

### 5. Start the Backend Server

**Development mode (with auto-reload):**
```bash
npm run dev
```

**Production mode:**
```bash
npm start
```

You should see:
```
✅ MongoDB Connected: localhost
🚀 Server running in development mode on port 8000
📡 API endpoint: http://localhost:8000/api/v1
```

### 6. Test the API

Visit: `http://localhost:8000/health`

You should see:
```json
{
  "success": true,
  "message": "Server is running",
  "environment": "development",
  "timestamp": "2024-..."
}
```

## Frontend Setup

### 1. Navigate to Project Root
```bash
cd ..  # If you're in the backend directory
```

### 2. Install Dependencies
```bash
npm install
# or if using pnpm:
pnpm install
```

### 3. Start the Development Server
```bash
npm run dev
# or
pnpm dev
```

The app should open at: `http://localhost:5173`

## Using the Application

### 1. Register a New Account
- Navigate to `http://localhost:5173`
- You'll be redirected to the login page
- Click "Create one" to register
- Fill in your details (email and password required)
- Click "CREATE ACCOUNT"

### 2. Complete Onboarding
- After registration, you'll be taken to the onboarding flow
- **Step 1:** Enter your physical stats (height in feet/inches, weight in lbs, age, gender)
- **Step 2:** Select activity level and goal
- **Step 3:** Review your personalized macro targets
- Click "START TRACKING"

### 3. Start Tracking
- Log meals by clicking the "+" button
- View progress on the home screen
- Explore other features (Recipes, AI Coach, Meal Planner, Progress)

### 4. Logout
- Scroll to the bottom of the home screen
- Click the logout button (power icon)

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login user
- `GET /api/v1/auth/me` - Get current user (requires auth)
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout user (requires auth)

### Profile
- `GET /api/v1/profile` - Get user profile (requires auth)
- `POST /api/v1/profile` - Create/update profile (requires auth)
- `DELETE /api/v1/profile` - Delete profile (requires auth)

### Meals
- `GET /api/v1/meals` - Get all meals (requires auth)
- `POST /api/v1/meals` - Create meal (requires auth)
- `PUT /api/v1/meals/:id` - Update meal (requires auth)
- `DELETE /api/v1/meals/:id` - Delete meal (requires auth)

## Architecture Features

### Backend
✅ **Multi-tenant architecture** - Each user has a unique tenant ID
✅ **JWT authentication** with refresh tokens
✅ **Rate limiting** - 100 requests per 15 minutes
✅ **Security headers** (Helmet)
✅ **Input validation** (express-validator)
✅ **Error handling** - Centralized error middleware
✅ **CORS** - Configured for frontend origin
✅ **Logging** - Morgan for request logging
✅ **Compression** - gzip compression for responses

### Frontend
✅ **React 18** with TypeScript
✅ **React Router** for navigation
✅ **Protected routes** - Auth required
✅ **Context API** for state management
✅ **Tailwind CSS** - Earth Performance theme
✅ **Motion animations** (Framer Motion)
✅ **Toast notifications** (Sonner)
✅ **Automatic token refresh** - Seamless auth

## Troubleshooting

### MongoDB Connection Issues

**Error: "MongoServerError: connect ECONNREFUSED"**
- Make sure MongoDB is running
- Check MongoDB port (default: 27017)

**Solution:**
```bash
# macOS
brew services start mongodb-community

# Linux
sudo systemctl start mongod

# Windows - Start MongoDB service from Services
```

### Backend Port Already in Use

**Error: "EADDRINUSE: address already in use :::8000"**

**Solution:**
```bash
# Find process using port 8000
lsof -i :8000  # macOS/Linux
netstat -ano | findstr :8000  # Windows

# Kill the process
kill -9 <PID>  # macOS/Linux
taskkill /PID <PID> /F  # Windows

# Or change port in backend/.env
PORT=8001
```

### CORS Errors

If you see CORS errors in the browser console:

1. Make sure backend is running
2. Check `CORS_ORIGIN` in `backend/.env` matches your frontend URL
3. Restart the backend server after changing `.env`

### Frontend Not Connecting to Backend

1. Check backend is running on `http://localhost:8000`
2. Verify `/src/app/services/api.ts` has correct `API_BASE_URL`
3. Check browser console for errors
4. Try the health endpoint: `http://localhost:8000/health`

## Production Deployment

### Backend

1. **Change environment variables:**
   - Set `NODE_ENV=production`
   - Update `JWT_SECRET` and `JWT_REFRESH_SECRET` with strong random strings
   - Update `MONGODB_URI` to your production database
   - Update `CORS_ORIGIN` to your production frontend URL

2. **Use process manager:**
   ```bash
   npm install -g pm2
   pm2 start src/server.js --name get-sparkd-api
   ```

3. **Set up reverse proxy (nginx):**
   ```nginx
   location /api {
       proxy_pass http://localhost:8000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection 'upgrade';
       proxy_set_header Host $host;
       proxy_cache_bypass $http_upgrade;
   }
   ```

### Frontend

1. **Update API URL** in `/src/app/services/api.ts`:
   ```typescript
   const API_BASE_URL = 'https://your-domain.com/api/v1';
   ```

2. **Build for production:**
   ```bash
   npm run build
   ```

3. **Deploy** the `dist` folder to your hosting service

## Support

For issues or questions, check:
- Backend logs in the terminal
- Browser console for frontend errors
- MongoDB logs: `/usr/local/var/log/mongodb/` (macOS)

## License

MIT
