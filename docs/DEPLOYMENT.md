# SKÅPA Docker Deployment Guide

This document describes how to use the automated Docker deployment system for SKÅPA.

## Prerequisites

Before deploying, ensure you have:

1. **Docker installed and running**
   ```bash
   docker --version
   ```

2. **Node.js and npm installed** (for running the deployment script)
   ```bash
   node --version
   npm --version
   ```

3. **Dependencies installed**
   ```bash
   npm install
   ```

## Quick Start

Deploy the application with a single command:

```bash
npm run deploy
```

This will:
- ✅ Build the Docker image
- ✅ Stop and remove any existing container
- ✅ Start a new container
- ✅ Perform health checks
- ✅ Make the app available at http://localhost:19891

## Available Commands

### Deploy (Full Deployment)
```bash
npm run deploy
```
Performs a complete deployment: builds the image, stops old containers, starts a new one, and runs health checks.

### Check Status
```bash
npm run deploy:status
```
Shows the current deployment status, including:
- Docker image information
- Container status and health
- Port mappings

### Start Container
```bash
npm run deploy:start
```
Starts a previously stopped container (without rebuilding).

### Stop Container
```bash
npm run deploy:stop
```
Stops the running container without removing it.

### View Logs
```bash
npm run deploy:logs
```
Shows the last 100 lines of container logs. You can specify a different number:
```bash
npm run deploy:logs 200  # Show last 200 lines
```

### Cleanup
```bash
npm run deploy:cleanup
```
Removes all containers and images created by the deployment system.

## Configuration

### Environment Variables

You can customize the deployment using environment variables:

```bash
# Change the host port (default: 19891)
HOST_PORT=3000 npm run deploy
```

### Advanced Configuration

For more advanced configuration, you can modify `deploy/deploy.ts` and adjust:

- `imageName`: Docker image name (default: `skapa-app`)
- `containerName`: Container name (default: `skapa-container`)
- `port`: Container internal port (default: `80`)
- `hostPort`: Host port to expose (default: `19891`)

## Deployment Architecture

The deployment uses a multi-stage Docker build:

1. **Builder Stage**
   - Uses Node.js 20 Alpine image
   - Installs dependencies
   - Builds the Vite application
   - Outputs static files to `/app/dist`

2. **Production Stage**
   - Uses Nginx Alpine image
   - Copies built static files
   - Serves the application on port 80
   - Includes optimized Nginx configuration

## File Structure

```
skapa/
├── deploy/             # Deployment folder
│   ├── deploy.ts       # Main deployment script
│   ├── Dockerfile      # Multi-stage Docker build
│   ├── .dockerignore   # Files to exclude from Docker build
│   └── nginx.conf      # Nginx server configuration
├── src/                # Application source code
└── docs/
    └── DEPLOYMENT.md   # This file
```

## Features

### 🚀 Intelligent Deployment
- Automatic Docker image building
- Zero-downtime deployments
- Health check verification

### 🔄 Rollback on Failure
- Automatic rollback if deployment fails
- Keeps your system in a consistent state

### 📊 Status Monitoring
- Real-time deployment status
- Container health checks
- Log viewing

### 🧹 Easy Cleanup
- One-command cleanup of all resources
- Safe removal of containers and images

## Troubleshooting

### Docker Not Running
**Error**: "Docker is not available"

**Solution**: Start Docker Desktop or the Docker daemon:
```bash
# Linux
sudo systemctl start docker

# macOS/Windows
# Start Docker Desktop application
```

### Port Already in Use
**Error**: "Port 19891 is already allocated"

**Solution**: Either stop the conflicting service or use a different port:
```bash
HOST_PORT=3000 npm run deploy
```

### Build Failures
**Error**: Build process fails

**Solution**:
1. Ensure all dependencies are installed: `npm install`
2. Try building locally first: `npm run build`
3. Check Docker has enough resources (memory/disk)

### Health Check Failures
**Error**: "Health check failed"

**Solution**:
1. Check container logs: `npm run deploy:logs`
2. Verify nginx configuration in `nginx.conf`
3. Ensure the build output is correct

## Production Considerations

### Security
- The nginx configuration includes basic security headers
- Consider adding HTTPS/SSL in production
- Review and adjust CORS policies as needed

### Performance
- Images are cached with long expiration times
- Gzip compression is enabled
- Consider using a CDN for static assets

### Monitoring
- Set up proper log aggregation
- Monitor container resource usage
- Consider health check endpoints for orchestration

## Example Workflows

### Development to Production
```bash
# 1. Develop locally
npm run dev

# 2. Test build
npm run build

# 3. Deploy to Docker
npm run deploy

# 4. Check status
npm run deploy:status

# 5. View logs
npm run deploy:logs
```

### Updating Deployment
```bash
# Make code changes...

# Redeploy (automatic rebuild)
npm run deploy
```

### Maintenance
```bash
# Stop for maintenance
npm run deploy:stop

# Later, restart
npm run deploy:start
```

## Docker Compose Alternative

If you prefer Docker Compose, create a `docker-compose.yml`:

```yaml
version: '3.8'

services:
  skapa:
    build: .
    ports:
      - "19891:80"
    restart: unless-stopped
    container_name: skapa-container
```

Then use:
```bash
docker-compose up -d
```

## Support

For issues related to:
- **Deployment script**: Check logs with `npm run deploy:logs`
- **Docker build**: Review the Dockerfile and build output
- **Application**: See the main project README.md

## License

This deployment system is part of the SKÅPA project and follows the same license.
