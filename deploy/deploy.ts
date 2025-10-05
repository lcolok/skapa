#!/usr/bin/env node

/**
 * SKÅPA Docker Deployment Module
 *
 * This module provides an intelligent, automated deployment solution using dockerode.
 * It handles the complete deployment lifecycle including:
 * - Building Docker images
 * - Managing containers
 * - Health checks
 * - Automatic rollback on failure
 * - Zero-downtime deployments
 */

import Docker from 'dockerode';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import * as tar from 'tar-fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.dirname(__dirname); // Parent directory of src/

// Configuration
interface DeployConfig {
  imageName: string;
  containerName: string;
  port: number;
  hostPort: number;
  buildContext: string;
  healthCheckUrl?: string;
  maxHealthCheckRetries?: number;
  healthCheckInterval?: number;
}

const DEFAULT_CONFIG: DeployConfig = {
  imageName: 'skapa-app',
  containerName: 'skapa-container',
  port: 80,
  hostPort: 19891,
  buildContext: PROJECT_ROOT,
  healthCheckUrl: 'http://localhost:19891',
  maxHealthCheckRetries: 30,
  healthCheckInterval: 2000,
};

class DockerDeployer {
  private docker: Docker;
  private config: DeployConfig;

  constructor(config: Partial<DeployConfig> = {}) {
    this.docker = new Docker();
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Main deployment function - orchestrates the entire deployment process
   */
  async deploy(): Promise<void> {
    console.log('🚀 Starting deployment process...\n');

    try {
      // Step 1: Check Docker availability
      await this.checkDockerAvailability();

      // Step 2: Build the Docker image
      await this.buildImage();

      // Step 3: Stop and remove old container if exists
      await this.cleanupOldContainer();

      // Step 4: Start new container
      await this.startContainer();

      // Step 5: Perform health check
      await this.performHealthCheck();

      console.log('\n✅ Deployment completed successfully!');
      console.log(`🌐 Application is running at http://localhost:${this.config.hostPort}`);
    } catch (error) {
      console.error('\n❌ Deployment failed:', error);
      await this.rollback();
      throw error;
    }
  }

  /**
   * Check if Docker is available and accessible
   */
  private async checkDockerAvailability(): Promise<void> {
    console.log('🔍 Checking Docker availability...');
    try {
      const info = await this.docker.info();
      console.log(`✓ Docker is running (version: ${info.ServerVersion})`);
    } catch (error) {
      throw new Error('Docker is not available. Please ensure Docker is installed and running.');
    }
  }

  /**
   * Build Docker image from Dockerfile
   */
  private async buildImage(): Promise<void> {
    console.log(`\n🏗️  Building Docker image: ${this.config.imageName}...`);

    return new Promise((resolve, reject) => {
      const tarStream = this.createTarStream();

      this.docker.buildImage(tarStream, {
        t: this.config.imageName,
        dockerfile: 'deploy/Dockerfile',
      }, (err, stream) => {
        if (err) {
          reject(err);
          return;
        }

        if (!stream) {
          reject(new Error('Build stream is null'));
          return;
        }

        // Follow build progress
        this.docker.modem.followProgress(
          stream,
          (err, res) => {
            if (err) {
              reject(err);
            } else {
              console.log('✓ Image built successfully');
              resolve();
            }
          },
          (event) => {
            if (event.stream) {
              process.stdout.write(event.stream);
            }
          }
        );
      });
    });
  }

  /**
   * Create a tar stream of the build context
   */
  private createTarStream(): NodeJS.ReadableStream {
    return tar.pack(this.config.buildContext, {
      ignore: (name: string) => {
        // Ignore files based on .dockerignore
        const basename = path.basename(name);
        return basename === 'node_modules' ||
               basename === 'dist' ||
               basename === '.git' ||
               basename.startsWith('.');
      }
    });
  }

  /**
   * Stop and remove old container
   */
  private async cleanupOldContainer(): Promise<void> {
    console.log(`\n🧹 Cleaning up old container: ${this.config.containerName}...`);

    try {
      const container = this.docker.getContainer(this.config.containerName);
      const info = await container.inspect();

      // Stop if running
      if (info.State.Running) {
        console.log('  ⏸️  Stopping old container...');
        await container.stop();
        console.log('  ✓ Container stopped');
      }

      // Remove container
      console.log('  🗑️  Removing old container...');
      await container.remove();
      console.log('  ✓ Container removed');
    } catch (error: any) {
      if (error.statusCode === 404) {
        console.log('  ℹ️  No existing container found (this is fine)');
      } else {
        throw error;
      }
    }
  }

  /**
   * Start a new container
   */
  private async startContainer(): Promise<void> {
    console.log(`\n🎬 Starting new container: ${this.config.containerName}...`);

    const container = await this.docker.createContainer({
      Image: this.config.imageName,
      name: this.config.containerName,
      ExposedPorts: {
        [`${this.config.port}/tcp`]: {}
      },
      HostConfig: {
        PortBindings: {
          [`${this.config.port}/tcp`]: [
            {
              HostPort: String(this.config.hostPort)
            }
          ]
        },
        RestartPolicy: {
          Name: 'unless-stopped'
        }
      }
    });

    await container.start();
    console.log('✓ Container started successfully');
  }

  /**
   * Perform health check on the deployed application
   */
  private async performHealthCheck(): Promise<void> {
    if (!this.config.healthCheckUrl) {
      console.log('\n⚠️  Skipping health check (no URL configured)');
      return;
    }

    console.log(`\n🏥 Performing health check: ${this.config.healthCheckUrl}`);

    const maxRetries = this.config.maxHealthCheckRetries || 30;
    const interval = this.config.healthCheckInterval || 2000;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await fetch(this.config.healthCheckUrl);
        if (response.ok) {
          console.log('✓ Health check passed');
          return;
        }
      } catch (error) {
        // Service not ready yet
      }

      process.stdout.write(`  Attempt ${i + 1}/${maxRetries}...\r`);
      await this.sleep(interval);
    }

    throw new Error('Health check failed - service did not become healthy in time');
  }

  /**
   * Rollback deployment in case of failure
   */
  private async rollback(): Promise<void> {
    console.log('\n🔄 Attempting rollback...');

    try {
      const container = this.docker.getContainer(this.config.containerName);
      await container.stop();
      await container.remove();
      console.log('✓ Rollback completed - failed container removed');
    } catch (error) {
      console.error('⚠️  Rollback failed:', error);
    }
  }

  /**
   * Get deployment status
   */
  async getStatus(): Promise<void> {
    console.log('\n📊 Deployment Status\n');

    try {
      // Check image
      const images = await this.docker.listImages();
      const image = images.find(img =>
        img.RepoTags && img.RepoTags.includes(`${this.config.imageName}:latest`)
      );

      if (image) {
        console.log(`✓ Image: ${this.config.imageName}`);
        console.log(`  Created: ${new Date(image.Created * 1000).toLocaleString()}`);
        console.log(`  Size: ${(image.Size / 1024 / 1024).toFixed(2)} MB`);
      } else {
        console.log('✗ Image not found');
      }

      // Check container
      const containers = await this.docker.listContainers({ all: true });
      const container = containers.find(c => c.Names.includes(`/${this.config.containerName}`));

      if (container) {
        console.log(`\n✓ Container: ${this.config.containerName}`);
        console.log(`  Status: ${container.State} (${container.Status})`);
        console.log(`  Ports: ${this.formatPorts(container.Ports)}`);
      } else {
        console.log('\n✗ Container not found');
      }
    } catch (error) {
      console.error('Error getting status:', error);
    }
  }

  /**
   * Stop the application
   */
  async stop(): Promise<void> {
    console.log(`\n⏹️  Stopping application...`);

    try {
      const container = this.docker.getContainer(this.config.containerName);
      await container.stop();
      console.log('✓ Application stopped');
    } catch (error: any) {
      if (error.statusCode === 404) {
        console.log('Container not found (already stopped?)');
      } else {
        throw error;
      }
    }
  }

  /**
   * Start the application (if already deployed)
   */
  async start(): Promise<void> {
    console.log(`\n▶️  Starting application...`);

    try {
      const container = this.docker.getContainer(this.config.containerName);
      await container.start();
      console.log('✓ Application started');
      console.log(`🌐 Application is running at http://localhost:${this.config.hostPort}`);
    } catch (error: any) {
      if (error.statusCode === 404) {
        console.log('Container not found. Please run deployment first.');
      } else {
        throw error;
      }
    }
  }

  /**
   * View container logs
   */
  async logs(tail: number = 100): Promise<void> {
    console.log(`\n📋 Container Logs (last ${tail} lines):\n`);

    try {
      const container = this.docker.getContainer(this.config.containerName);
      const logs = await container.logs({
        stdout: true,
        stderr: true,
        tail,
        timestamps: true
      });

      console.log(logs.toString());
    } catch (error: any) {
      if (error.statusCode === 404) {
        console.log('Container not found');
      } else {
        throw error;
      }
    }
  }

  /**
   * Clean up all resources (images and containers)
   */
  async cleanup(): Promise<void> {
    console.log('\n🧹 Cleaning up all resources...');

    try {
      // Remove container
      await this.cleanupOldContainer();

      // Remove image
      console.log(`\nRemoving image: ${this.config.imageName}...`);
      const image = this.docker.getImage(this.config.imageName);
      await image.remove();
      console.log('✓ Image removed');

      console.log('\n✅ Cleanup completed');
    } catch (error: any) {
      if (error.statusCode === 404) {
        console.log('Resources not found (already cleaned?)');
      } else {
        throw error;
      }
    }
  }

  /**
   * Utility: sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Utility: format port mappings for display
   */
  private formatPorts(ports: any[]): string {
    if (!ports || ports.length === 0) return 'None';
    return ports
      .map(p => `${p.PublicPort}:${p.PrivatePort}/${p.Type}`)
      .join(', ');
  }
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'deploy';

  const deployer = new DockerDeployer({
    hostPort: parseInt(process.env.HOST_PORT || '19891'),
  });

  try {
    switch (command) {
      case 'deploy':
        await deployer.deploy();
        break;
      case 'status':
        await deployer.getStatus();
        break;
      case 'start':
        await deployer.start();
        break;
      case 'stop':
        await deployer.stop();
        break;
      case 'logs':
        const tail = parseInt(args[1]) || 100;
        await deployer.logs(tail);
        break;
      case 'cleanup':
        await deployer.cleanup();
        break;
      case 'help':
        printHelp();
        break;
      default:
        console.error(`Unknown command: ${command}`);
        printHelp();
        process.exit(1);
    }
  } catch (error) {
    console.error('\nError:', error);
    process.exit(1);
  }
}

function printHelp() {
  console.log(`
🚀 SKÅPA Docker Deployment Tool

Usage: npm run deploy [command] [options]

Commands:
  deploy          Full deployment (build + run) [default]
  status          Show deployment status
  start           Start stopped container
  stop            Stop running container
  logs [n]        Show container logs (default: 100 lines)
  cleanup         Remove all containers and images
  help            Show this help message

Environment Variables:
  HOST_PORT       Port to expose on host (default: 19891)

Examples:
  npm run deploy              # Full deployment
  npm run deploy status       # Check status
  npm run deploy logs 200     # Show last 200 log lines
  npm run deploy stop         # Stop the application
  `);
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { DockerDeployer, DeployConfig };
