#!/bin/bash

# Intelligent Finance - Deployment Script
# This script helps you deploy your app to ServerAvatar

echo "🚀 Starting Intelligent Finance Deployment..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    print_error "package.json not found. Please run this script from your project root directory."
    exit 1
fi

# Check if git is initialized
if [ ! -d ".git" ]; then
    print_warning "Git not initialized. Initializing now..."
    git init
    git add .
    git commit -m "Initial commit: Intelligent Finance app"
fi

# Check if we have a remote origin
if ! git remote get-url origin > /dev/null 2>&1; then
    print_warning "No GitHub remote found. Please add your GitHub repository:"
    echo "git remote add origin https://github.com/YOUR_USERNAME/intelligent-finance.git"
    echo "Then run this script again."
    exit 1
fi

# Install dependencies
print_status "Installing dependencies..."
npm ci

# Build the application
print_status "Building application..."
npm run build

# Check if build was successful
if [ ! -d "dist" ]; then
    print_error "Build failed! dist directory not found."
    exit 1
fi

print_status "Build successful! dist directory created."

# Add and commit changes
print_status "Committing changes..."
git add .
git commit -m "Deploy: $(date '+%Y-%m-%d %H:%M:%S')"

# Push to GitHub
print_status "Pushing to GitHub..."
git push origin main

print_status "Deployment complete! 🎉"
print_status "Your app should be building on ServerAvatar now."
print_status "Check your ServerAvatar dashboard for build status."

echo ""
echo "📋 Next steps:"
echo "1. Check your ServerAvatar dashboard"
echo "2. Wait for the build to complete"
echo "3. Visit your deployed app URL"
echo "4. Test all features to make sure everything works"
