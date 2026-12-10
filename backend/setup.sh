#!/bin/bash

echo "🚀 Setting up Nutra Vida Backend..."
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

# Check if MongoDB is running
if ! pgrep -x "mongod" > /dev/null; then
    echo "⚠️  Warning: MongoDB doesn't appear to be running."
    echo "   Please start MongoDB before running the server."
    echo ""
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file..."
    cp .env.example .env
    echo "✅ .env file created. Please update it with your configuration."
else
    echo "✅ .env file already exists."
fi

echo ""
echo "✨ Setup complete!"
echo ""
echo "To start the server:"
echo "  Development: npm run dev"
echo "  Production:  npm start"
echo ""
echo "Make sure to:"
echo "  1. Start MongoDB (if not running)"
echo "  2. Update .env with your configuration"
echo "  3. Run 'npm run dev' to start the server"
echo ""
