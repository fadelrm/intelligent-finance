# Intelligent Finance - Deployment Guide

## Overview

This guide covers deploying Intelligent Finance to GreenCloud via ServerAvatar with Nginx configuration for SPA fallback and SSL.

## Prerequisites

- GreenCloud account
- ServerAvatar account
- Domain name (infin.storo.biz.id)
- Node.js 20 LTS installed on server

## Step 1: Server Setup

### 1.1 Create App on ServerAvatar

1. Log into ServerAvatar dashboard
2. Create new application:
   - **Name**: intelligent-finance
   - **Runtime**: Node.js 20 LTS
   - **Port**: 3000 (for build process)
   - **Domain**: infin.storo.biz.id

### 1.2 Server Configuration

```bash
# Update system packages
sudo apt update && sudo apt upgrade -y

# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install Nginx
sudo apt install nginx -y

# Install PM2 for process management
sudo npm install -g pm2
```

## Step 2: Application Deployment

### 2.1 Clone and Build

```bash
# Clone repository (or upload files)
git clone <repository-url> /var/www/intelligent-finance
cd /var/www/intelligent-finance

# Install dependencies
npm ci

# Build application
npm run build

# Verify build
ls -la dist/
```

### 2.2 Environment Configuration

Create `.env` file for build-time variables:

```bash
# .env
VITE_POSTHOG_KEY=your_posthog_key_here
VITE_POSTHOG_HOST=https://app.posthog.com
VITE_SENTRY_DSN=your_sentry_dsn_here
NODE_ENV=production
```

## Step 3: Nginx Configuration

### 3.1 Create Nginx Site Configuration

```bash
sudo nano /etc/nginx/sites-available/intelligent-finance
```

Add the following configuration:

```nginx
server {
    listen 80;
    server_name infin.storo.biz.id;
    
    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name infin.storo.biz.id;
    
    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/infin.storo.biz.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/infin.storo.biz.id/privkey.pem;
    
    # SSL Security Settings
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;
    
    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com https://aistudiocdn.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.tailwindcss.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://api.openai.com https://generativelanguage.googleapis.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self';" always;
    
    # Root directory
    root /var/www/intelligent-finance/dist;
    index index.html;
    
    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/json
        application/javascript
        application/xml+rss
        application/atom+xml
        image/svg+xml;
    
    # Brotli compression (if available)
    # brotli on;
    # brotli_comp_level 6;
    # brotli_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
    
    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        access_log off;
    }
    
    # Cache HTML files for shorter period
    location ~* \.html$ {
        expires 1h;
        add_header Cache-Control "public";
    }
    
    # SPA fallback - serve index.html for all routes
    location / {
        try_files $uri $uri/ /index.html;
    }
    
    # Security - deny access to sensitive files
    location ~ /\. {
        deny all;
        access_log off;
        log_not_found off;
    }
    
    location ~ /(\.env|package\.json|package-lock\.json|tsconfig\.json|vite\.config\.ts)$ {
        deny all;
        access_log off;
        log_not_found off;
    }
    
    # Health check endpoint
    location /health {
        access_log off;
        return 200 "healthy\n";
        add_header Content-Type text/plain;
    }
}
```

### 3.2 Enable Site and Restart Nginx

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/intelligent-finance /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
sudo systemctl enable nginx
```

## Step 4: SSL Certificate

### 4.1 Install Certbot

```bash
sudo apt install certbot python3-certbot-nginx -y
```

### 4.2 Obtain SSL Certificate

```bash
sudo certbot --nginx -d infin.storo.biz.id
```

Follow the prompts to complete SSL setup.

### 4.3 Auto-renewal

```bash
sudo crontab -e
```

Add the following line for automatic renewal:

```
0 12 * * * /usr/bin/certbot renew --quiet
```

## Step 5: Monitoring and Maintenance

### 5.1 Log Monitoring

```bash
# Nginx access logs
sudo tail -f /var/log/nginx/access.log

# Nginx error logs
sudo tail -f /var/log/nginx/error.log

# Application logs (if using PM2)
pm2 logs intelligent-finance
```

### 5.2 Performance Monitoring

```bash
# Check Nginx status
sudo systemctl status nginx

# Check disk usage
df -h

# Check memory usage
free -h

# Check CPU usage
top
```

### 5.3 Backup Strategy

```bash
# Create backup script
sudo nano /usr/local/bin/backup-intelligent-finance.sh
```

```bash
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/var/backups/intelligent-finance"
APP_DIR="/var/www/intelligent-finance"

mkdir -p $BACKUP_DIR

# Backup application files
tar -czf $BACKUP_DIR/app_$DATE.tar.gz -C $APP_DIR .

# Keep only last 7 days of backups
find $BACKUP_DIR -name "app_*.tar.gz" -mtime +7 -delete

echo "Backup completed: app_$DATE.tar.gz"
```

```bash
# Make executable
sudo chmod +x /usr/local/bin/backup-intelligent-finance.sh

# Add to crontab for daily backups
sudo crontab -e
# Add: 0 2 * * * /usr/local/bin/backup-intelligent-finance.sh
```

## Step 6: Deployment Automation

### 6.1 Create Deployment Script

```bash
nano /var/www/intelligent-finance/deploy.sh
```

```bash
#!/bin/bash
set -e

echo "Starting deployment..."

# Pull latest changes
git pull origin main

# Install dependencies
npm ci

# Build application
npm run build

# Test build
if [ ! -d "dist" ]; then
    echo "Build failed - dist directory not found"
    exit 1
fi

# Backup current deployment
sudo cp -r /var/www/intelligent-finance/dist /var/www/intelligent-finance/dist.backup.$(date +%Y%m%d_%H%M%S)

# Deploy new build
sudo rm -rf /var/www/intelligent-finance/dist
sudo cp -r dist /var/www/intelligent-finance/

# Set permissions
sudo chown -R www-data:www-data /var/www/intelligent-finance/dist
sudo chmod -R 755 /var/www/intelligent-finance/dist

# Test Nginx configuration
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx

echo "Deployment completed successfully!"
```

```bash
chmod +x /var/www/intelligent-finance/deploy.sh
```

## Step 7: Environment Variables

### 7.1 Build-time Variables

Set these in your `.env` file before building:

```bash
# Analytics (optional)
VITE_POSTHOG_KEY=your_posthog_key
VITE_POSTHOG_HOST=https://app.posthog.com
VITE_SENTRY_DSN=your_sentry_dsn

# Build environment
NODE_ENV=production
```

### 7.2 Runtime Configuration

The application uses local storage for user data and API keys, so no server-side environment variables are needed for runtime.

## Troubleshooting

### Common Issues

1. **404 errors on page refresh**
   - Ensure Nginx SPA fallback is configured correctly
   - Check that `try_files $uri $uri/ /index.html;` is in the location block

2. **SSL certificate issues**
   - Verify domain DNS is pointing to the server
   - Check certificate status: `sudo certbot certificates`
   - Renew if needed: `sudo certbot renew`

3. **Build failures**
   - Check Node.js version: `node --version`
   - Clear npm cache: `npm cache clean --force`
   - Delete node_modules and reinstall: `rm -rf node_modules && npm ci`

4. **Performance issues**
   - Enable gzip compression in Nginx
   - Check server resources: `htop`, `df -h`
   - Monitor Nginx logs for errors

### Health Checks

```bash
# Check if site is responding
curl -I https://infin.storo.biz.id

# Check SSL certificate
openssl s_client -connect infin.storo.biz.id:443 -servername infin.storo.biz.id

# Check Nginx status
sudo systemctl status nginx
```

## Security Considerations

1. **Firewall Configuration**
   ```bash
   sudo ufw allow 22    # SSH
   sudo ufw allow 80    # HTTP
   sudo ufw allow 443   # HTTPS
   sudo ufw enable
   ```

2. **Regular Updates**
   ```bash
   sudo apt update && sudo apt upgrade -y
   ```

3. **File Permissions**
   ```bash
   sudo chown -R www-data:www-data /var/www/intelligent-finance
   sudo chmod -R 755 /var/www/intelligent-finance
   ```

This deployment guide provides a complete setup for hosting Intelligent Finance on GreenCloud via ServerAvatar with proper Nginx configuration, SSL, and monitoring.

