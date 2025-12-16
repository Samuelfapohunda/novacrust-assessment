# Production Scaling Guide

This document outlines strategies and best practices for scaling the NestJS Wallet Service in a production environment.

## Database Selection

### Current: In-Memory Storage
- **Pros**: Fast, simple, no setup required
- **Cons**: Data lost on restart, no persistence, single-server limit

### Recommended: PostgreSQL
- **Why PostgreSQL?**
  - ACID compliance for financial transactions
  - Strong consistency guarantees
  - Support for row-level locking
  - Mature ecosystem
  - Excellent JSON support for transaction metadata

### Schema Design

```sql
-- Wallets table
CREATE TABLE wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  balance DECIMAL(19,4) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 1  -- For optimistic locking
);

CREATE INDEX idx_wallets_created_at ON wallets(created_at);

-- Transactions table
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES wallets(id),
  type VARCHAR(20) NOT NULL CHECK (type IN ('FUND', 'TRANSFER_IN', 'TRANSFER_OUT')),
  amount DECIMAL(19,4) NOT NULL CHECK (amount > 0),
  related_wallet_id UUID REFERENCES wallets(id),
  idempotency_key VARCHAR(255) UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_transactions_wallet_id ON transactions(wallet_id);
CREATE INDEX idx_transactions_created_at ON transactions(created_at);
CREATE INDEX idx_transactions_idempotency_key ON transactions(idempotency_key) WHERE idempotency_key IS NOT NULL;
```

### Implementing Database Transactions

```typescript
async transfer(transferDto: TransferDto): Promise<TransferResult> {
  return await this.dataSource.transaction(async (manager) => {
    // Lock sender wallet for update
    const fromWallet = await manager
      .createQueryBuilder(Wallet, 'wallet')
      .where('wallet.id = :id', { id: transferDto.fromWalletId })
      .setLock('pessimistic_write')
      .getOne();

    if (!fromWallet) {
      throw new WalletNotFoundException(transferDto.fromWalletId);
    }

    if (fromWallet.balance < transferDto.amount) {
      throw new InsufficientBalanceException(/* ... */);
    }

    // Update balances
    await manager.decrement(Wallet, { id: fromWallet.id }, 'balance', transferDto.amount);
    await manager.increment(Wallet, { id: transferDto.toWalletId }, 'balance', transferDto.amount);

    // Record transactions
    // ... transaction creation logic

    return result;
  });
}
```

## Horizontal Scaling Strategies

### 1. Stateless Application Layer
- **Current**: In-memory storage ties data to specific instances
- **Production**: Move all state to database/cache
- **Benefit**: Any instance can handle any request

### 2. Load Balancing

```nginx
upstream wallet_service {
  least_conn;  # Route to server with fewest connections
  server app1:3000 max_fails=3 fail_timeout=30s;
  server app2:3000 max_fails=3 fail_timeout=30s;
  server app3:3000 max_fails=3 fail_timeout=30s;
}

server {
  listen 80;
  location / {
    proxy_pass http://wallet_service;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

### 3. Database Scaling

**Read Replicas**
- Route read operations (GET wallet details) to replicas
- Write operations (fund, transfer) go to primary
- Reduces load on primary database

**Connection Pooling**
```typescript
TypeOrmModule.forRoot({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: 5432,
  poolSize: 20,  // Adjust based on load
  extra: {
    max: 20,
    min: 5,
    idleTimeoutMillis: 30000,
  },
}),
```

## Caching Strategies

### 1. Redis for Wallet Balance Caching

```typescript
@Injectable()
export class WalletService {
  constructor(
    private readonly cacheManager: Cache,
  ) {}

  async getWallet(walletId: string) {
    // Check cache first
    const cached = await this.cacheManager.get(`wallet:${walletId}`);
    if (cached) {
      return cached;
    }

    // Fetch from database
    const wallet = await this.walletRepository.findOne({ where: { id: walletId }});
    
    // Cache for 60 seconds
    await this.cacheManager.set(`wallet:${walletId}`, wallet, 60);
    
    return wallet;
  }

  async fundWallet(walletId: string, amount: number) {
    // Update database
    const wallet = await this.updateBalance(walletId, amount);
    
    // Invalidate cache
    await this.cacheManager.del(`wallet:${walletId}`);
    
    return wallet;
  }
}
```

### 2. Cache Invalidation Strategy
- **Write-through**: Update cache when updating database
- **Cache-aside**: Invalidate cache on write, populate on read
- **TTL**: Set short TTLs for financial data (30-60 seconds)

## Security and Authentication

### 1. Authentication (JWT)

```typescript
// auth.guard.ts
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

// wallet.controller.ts
@Controller('wallets')
@UseGuards(JwtAuthGuard)
export class WalletController {
  @Post()
  createWallet(@User() user: UserPayload) {
    // Only authenticated users can create wallets
    return this.walletService.createWallet(user.id);
  }
}
```

### 2. Authorization
- Wallet ownership validation
- Role-based access control (RBAC)
- API key authentication for service-to-service

### 3. Rate Limiting

```typescript
import { ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      ttl: 60,
      limit: 100,  // 100 requests per minute
    }),
  ],
})
export class AppModule {}

// Apply to specific endpoints
@Controller('wallets')
@UseGuards(ThrottlerGuard)
export class WalletController {}
```

## Performance Optimization

### 1. Database Indexing
- Index on `wallet_id` for fast transaction lookups
- Composite index on `(wallet_id, created_at)` for transaction history queries
- Index on `idempotency_key` for duplicate detection

### 2. Query Optimization
```typescript
// Bad: N+1 query problem
const wallets = await this.walletRepository.find();
for (const wallet of wallets) {
  wallet.transactions = await this.transactionRepository.find({ walletId: wallet.id });
}

// Good: Single query with join
const wallets = await this.walletRepository
  .createQueryBuilder('wallet')
  .leftJoinAndSelect('wallet.transactions', 'transaction')
  .getMany();
```

### 3. Pagination
```typescript
@Get()
async getAllWallets(
  @Query('page') page = 1,
  @Query('limit') limit = 20,
) {
  const [wallets, total] = await this.walletRepository.findAndCount({
    skip: (page - 1) * limit,
    take: limit,
    order: { createdAt: 'DESC' },
  });
  
  return {
    data: wallets,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}
```

## Monitoring and Observability

### 1. Application Metrics
```typescript
import { PrometheusModule } from '@willsoto/nestjs-prometheus';

@Module({
  imports: [
    PrometheusModule.register({
      defaultMetrics: { enabled: true },
    }),
  ],
})
export class AppModule {}

// Custom metrics
@Injectable()
export class WalletService {
  private transferCounter = new Counter({
    name: 'wallet_transfers_total',
    help: 'Total number of wallet transfers',
  });

  async transfer(dto: TransferDto) {
    this.transferCounter.inc();
    // ... transfer logic
  }
}
```

### 2. Logging Strategy
```typescript
import { Logger } from '@nestjs/common';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  async transfer(dto: TransferDto) {
    this.logger.log(`Transfer initiated: ${dto.fromWalletId} -> ${dto.toWalletId} (${dto.amount})`);
    
    try {
      const result = await this.performTransfer(dto);
      this.logger.log(`Transfer completed: ${dto.fromWalletId} -> ${dto.toWalletId}`);
      return result;
    } catch (error) {
      this.logger.error(`Transfer failed: ${error.message}`, error.stack);
      throw error;
    }
  }
}
```

### 3. Distributed Tracing
- Use OpenTelemetry for request tracing
- Track request flow across services
- Identify bottlenecks and performance issues

## Disaster Recovery

### 1. Database Backups
- Automated daily backups
- Point-in-time recovery capability
- Regular backup restoration testing

### 2. High Availability
- Multi-AZ database deployment
- Automatic failover
- Health checks and auto-recovery

### 3. Audit Trail
```typescript
// Create immutable audit log
CREATE TABLE audit_log (
  id UUID PRIMARY KEY,
  entity_type VARCHAR(50),
  entity_id UUID,
  action VARCHAR(20),
  old_value JSONB,
  new_value JSONB,
  user_id UUID,
  ip_address INET,
  created_at TIMESTAMP DEFAULT NOW()
);
```

## Event Sourcing (Advanced)

For ultimate scalability and auditability, consider event sourcing:

```typescript
// Events
interface WalletFundedEvent {
  walletId: string;
  amount: number;
  timestamp: Date;
}

interface TransferExecutedEvent {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  timestamp: Date;
}

// Store all events
@Injectable()
export class WalletEventStore {
  async appendEvent(event: WalletEvent) {
    await this.eventRepository.save(event);
    await this.eventBus.publish(event);
  }

  // Rebuild wallet state from events
  async getWalletState(walletId: string): Promise<Wallet> {
    const events = await this.eventRepository.find({ walletId });
    return events.reduce((state, event) => applyEvent(state, event), initialState);
  }
}
```

**Benefits:**
- Complete audit trail
- Time-travel debugging
- Easy to replay events
- Enables CQRS patterns

## Cost Optimization

### 1. Auto-scaling
```yaml
# Kubernetes HPA example
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: wallet-service
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: wallet-service
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

### 2. Database Connection Pooling
- Reuse connections instead of creating new ones
- Reduce connection overhead
- Lower database resource usage

### 3. Caching
- Reduce database queries
- Lower latency
- Lower infrastructure costs

## Compliance and Regulatory

### 1. Data Residency
- Store data in specific geographic regions
- Comply with GDPR, SOC2, etc.

### 2. Encryption
- Encrypt sensitive data at rest
- Use TLS for data in transit
- Encrypt database backups

### 3. PCI DSS Compliance
- If handling card payments
- Regular security audits
- Penetration testing

## Recommended Tech Stack for Production

```
Application Layer:
- NestJS with clustering (PM2 or native cluster module)
- TypeScript (strict mode)

Database:
- PostgreSQL 14+ (primary)
- Read replicas for scaling
- pgBouncer for connection pooling

Caching:
- Redis 6+ for application cache
- Redis Cluster for high availability

Message Queue (for async operations):
- RabbitMQ or Apache Kafka
- For event processing, notifications

Monitoring:
- Prometheus + Grafana for metrics
- ELK Stack (Elasticsearch, Logstash, Kibana) for logs
- Sentry for error tracking
- Jaeger for distributed tracing

Infrastructure:
- Kubernetes for orchestration
- Docker for containerization
- Terraform for IaC
- AWS/GCP/Azure

CI/CD:
- GitHub Actions / GitLab CI
- Automated testing and deployment
```

## Summary

Scaling the wallet service from development to production requires:

1. **Database**: Migrate from in-memory to PostgreSQL with proper indexing
2. **Stateless Architecture**: Move all state to external storage
3. **Caching**: Implement Redis for frequently accessed data
4. **Security**: Add authentication, authorization, and rate limiting
5. **Monitoring**: Comprehensive logging, metrics, and tracing
6. **High Availability**: Multi-instance deployment with load balancing
7. **Disaster Recovery**: Backups, failover, and audit trails

Start with a single database and application instance, then scale horizontally as traffic grows.
