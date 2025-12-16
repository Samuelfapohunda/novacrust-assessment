# NestJS Wallet Service

A simple, production-ready wallet service built with NestJS that supports wallet creation, funding, and transfers with comprehensive validation and transaction history tracking.

## Features

✅ **Wallet Management**: Create and manage wallets with unique IDs  
✅ **Fund Wallets**: Add funds to wallets with validation  
✅ **Transfer Between Wallets**: Securely transfer funds with balance checks  
✅ **Transaction History**: Complete audit trail of all operations  
✅ **Idempotency**: Prevent duplicate operations with idempotency keys  
✅ **Comprehensive Validation**: Input validation with meaningful error messages  
✅ **Unit Tests**: Full test coverage for all operations

## Tech Stack

- **NestJS** - Progressive Node.js framework
- **TypeScript** - Type-safe development
- **Class Validator** - DTO validation
- **UUID** - Unique identifier generation
- **In-Memory Storage** - Fast, simple data storage

## Setup Instructions

### Prerequisites

- Node.js (v16 or higher)
- npm (v7 or higher)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd novacrust-assessment
```

2. Install dependencies:
```bash
npm install
```

3. Run the application:
```bash
# Development mode
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

The server will start on `http://localhost:3000`

### Running Tests

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:cov

# Run tests in watch mode
npm run test:watch
```

## API Documentation

### Base URL
```
http://localhost:3000
```

### 1. Create Wallet

**Endpoint:** `POST /wallets`

**Request Body:**
```json
{
  "currency": "USD"
}
```

**Response:** (201 Created)
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "currency": "USD",
  "balance": 0,
  "createdAt": "2025-12-16T12:00:00.000Z",
  "updatedAt": "2025-12-16T12:00:00.000Z"
}
```

### 2. Fund Wallet

**Endpoint:** `POST /wallets/:id/fund`

**Request Body:**
```json
{
  "amount": 100.50,
  "idempotencyKey": "optional-unique-key"
}
```

**Response:** (200 OK)
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "currency": "USD",
  "balance": 100.50,
  "createdAt": "2025-12-16T12:00:00.000Z",
  "updatedAt": "2025-12-16T12:01:00.000Z"
}
```

**Validation:**
- Amount must be a positive number
- Wallet ID must exist

### 3. Transfer Between Wallets

**Endpoint:** `POST /wallets/transfer`

**Request Body:**
```json
{
  "fromWalletId": "550e8400-e29b-41d4-a716-446655440000",
  "toWalletId": "660e8400-e29b-41d4-a716-446655440001",
  "amount": 50.25,
  "idempotencyKey": "optional-unique-key"
}
```

**Response:** (200 OK)
```json
{
  "fromWallet": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "currency": "USD",
    "balance": 50.25,
    "createdAt": "2025-12-16T12:00:00.000Z",
    "updatedAt": "2025-12-16T12:02:00.000Z"
  },
  "toWallet": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "currency": "USD",
    "balance": 50.25,
    "createdAt": "2025-12-16T12:00:00.000Z",
    "updatedAt": "2025-12-16T12:02:00.000Z"
  }
}
```

**Validation:**
- Both wallet IDs must exist and be valid UUIDs
- Amount must be positive
- Sender must have sufficient balance
- Cannot transfer to the same wallet

### 4. Get Wallet Details

**Endpoint:** `GET /wallets/:id`

**Response:** (200 OK)
```json
{
  "wallet": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "currency": "USD",
    "balance": 150.75,
    "createdAt": "2025-12-16T12:00:00.000Z",
    "updatedAt": "2025-12-16T12:05:00.000Z"
  },
  "transactions": [
    {
      "id": "770e8400-e29b-41d4-a716-446655440002",
      "walletId": "550e8400-e29b-41d4-a716-446655440000",
      "type": "FUND",
      "amount": 100,
      "createdAt": "2025-12-16T12:01:00.000Z"
    },
    {
      "id": "880e8400-e29b-41d4-a716-446655440003",
      "walletId": "550e8400-e29b-41d4-a716-446655440000",
      "type": "TRANSFER_IN",
      "amount": 50.75,
      "relatedWalletId": "660e8400-e29b-41d4-a716-446655440001",
      "createdAt": "2025-12-16T12:02:00.000Z"
    }
  ]
}
```

### 5. Get All Wallets

**Endpoint:** `GET /wallets`

**Response:** (200 OK)
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "currency": "USD",
    "balance": 150.75,
    "createdAt": "2025-12-16T12:00:00.000Z",
    "updatedAt": "2025-12-16T12:05:00.000Z"
  }
]
```

## Error Responses

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Insufficient balance in wallet 550e8400-e29b-41d4-a716-446655440000. Required: 100, Available: 50",
  "error": "Bad Request"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Wallet with ID 550e8400-e29b-41d4-a716-446655440000 not found",
  "error": "Not Found"
}
```

### 409 Conflict
```json
{
  "statusCode": 409,
  "message": "Transaction with idempotency key unique-key-123 already processed",
  "error": "Conflict"
}
```

## Project Structure

```
src/
├── wallet/
│   ├── dto/
│   │   ├── create-wallet.dto.ts      # Wallet creation validation
│   │   ├── fund-wallet.dto.ts        # Fund operation validation
│   │   └── transfer.dto.ts           # Transfer validation
│   ├── entities/
│   │   ├── wallet.entity.ts          # Wallet model
│   │   └── transaction.entity.ts     # Transaction model
│   ├── exceptions/
│   │   └── wallet.exceptions.ts      # Custom exceptions
│   ├── wallet.controller.ts          # REST endpoints
│   ├── wallet.service.ts             # Business logic
│   ├── wallet.service.spec.ts        # Unit tests
│   └── wallet.module.ts              # Module definition
├── app.module.ts                      # Root module
└── main.ts                            # Application entry point
```

## Assumptions Made

1. **Single Currency**: Currently supports only USD. Multi-currency support can be added by:
   - Adding currency conversion logic
   - Validating matching currencies in transfers
   - Storing exchange rates

2. **In-Memory Storage**: Data is stored in memory (Maps) for simplicity:
   - Fast and simple for demonstration
   - No external database required
   - Data is lost on server restart
   - Production would use PostgreSQL or similar

3. **Decimal Precision**: Using JavaScript numbers for amounts:
   - Acceptable for demonstration
   - Production should use libraries like `decimal.js` or `big.js` for financial precision

4. **Synchronous Operations**: All operations are synchronous:
   - In-memory operations are instant
   - Production with database would use async/await

5. **No Authentication**: No user authentication or authorization:
   - Public endpoints for demonstration
   - Production needs JWT/OAuth2

6. **No Rate Limiting**: No request throttling:
   - Production should implement rate limiting
   - Prevent abuse and DDoS

7. **Transaction Atomicity**: Using in-memory operations ensures atomicity:
   - No partial updates possible
   - Database implementation would need transactions

## Idempotency

The service supports idempotency for fund and transfer operations:

- **Purpose**: Prevent duplicate operations from network retries or client errors
- **Implementation**: Optional `idempotencyKey` parameter in request body
- **Behavior**: 
  - First request with a key succeeds normally
  - Subsequent requests with the same key return 409 Conflict
- **Use Case**: Safe retries in distributed systems

**Example:**
```bash
# First request succeeds
POST /wallets/:id/fund
{
  "amount": 100,
  "idempotencyKey": "unique-key-123"
}

# Retry with same key returns 409 Conflict
POST /wallets/:id/fund
{
  "amount": 100,
  "idempotencyKey": "unique-key-123"
}
```

## Testing the API

Use the included **Postman collection** (`postman_collection.json`) to test all endpoints with example requests.

### Quick Test Flow

1. **Create two wallets**
2. **Fund the first wallet**
3. **Transfer funds between wallets**
4. **Fetch wallet details** to see transaction history

### Example using cURL

```bash
# Create a wallet
curl -X POST http://localhost:3000/wallets \
  -H "Content-Type: application/json" \
  -d '{"currency": "USD"}'

# Fund wallet (replace :id with actual wallet ID)
curl -X POST http://localhost:3000/wallets/:id/fund \
  -H "Content-Type: application/json" \
  -d '{"amount": 100}'

# Transfer between wallets
curl -X POST http://localhost:3000/wallets/transfer \
  -H "Content-Type: application/json" \
  -d '{
    "fromWalletId": "wallet-1-id",
    "toWalletId": "wallet-2-id",
    "amount": 50
  }'

# Get wallet details
curl http://localhost:3000/wallets/:id
```

## Production Considerations

For production deployment, see [SCALING.md](SCALING.md) for detailed recommendations on:
- Database selection and schema design
- Horizontal scaling strategies
- Caching and performance optimization
- Security and authentication
- Monitoring and observability
- Rate limiting and DDoS protection

## License

UNLICENSED - For assessment purposes only
