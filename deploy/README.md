# Deploy 目录

这个目录包含了 SKÅPA 项目的所有部署相关文件。

## 📁 文件说明

### deploy.ts
主要的部署脚本，使用 dockerode 实现自动化部署功能。

**功能：**
- 🏗️ 自动构建 Docker 镜像
- 🚀 智能容器管理
- 🔄 失败自动回滚
- 📊 部署状态监控
- 📋 日志查看

### Dockerfile
多阶段 Docker 构建配置文件。

**特点：**
- 使用 Node.js 20 Alpine 构建
- 使用 Nginx Alpine 作为生产服务器
- 优化的镜像大小

### nginx.conf
Nginx 服务器配置文件。

**配置项：**
- Gzip 压缩
- 静态文件缓存
- 安全头部
- SPA 路由支持

### .dockerignore
Docker 构建时忽略的文件列表。

**忽略项：**
- node_modules
- dist
- .git
- 开发配置文件

## 🚀 使用方法

从项目根目录运行以下命令：

```bash
# 完整部署
npm run deploy

# 查看状态
npm run deploy:status

# 查看日志
npm run deploy:logs

# 停止应用
npm run deploy:stop

# 启动应用
npm run deploy:start

# 清理资源
npm run deploy:cleanup
```

## 📝 配置说明

默认配置：
- **镜像名称**: `skapa-app`
- **容器名称**: `skapa-container`
- **主机端口**: `19891`
- **容器端口**: `80`

可以通过环境变量修改端口：
```bash
HOST_PORT=3000 npm run deploy
```

## 📚 详细文档

完整的部署文档请参考：[docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md)
