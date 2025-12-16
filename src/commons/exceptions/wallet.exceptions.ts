import { HttpException, HttpStatus } from '@nestjs/common';

export class WalletNotFoundException extends HttpException {
    constructor(walletId: string) {
        super(`Wallet with ID ${walletId} not found`, HttpStatus.NOT_FOUND);
    }
}

export class InsufficientBalanceException extends HttpException {
    constructor(walletId: string, required: number, available: number) {
        super(
            `Insufficient balance in wallet ${walletId}. Required: ${required}, Available: ${available}`,
            HttpStatus.BAD_REQUEST,
        );
    }
}

export class InvalidAmountException extends HttpException {
    constructor(message: string = 'Invalid amount provided') {
        super(message, HttpStatus.BAD_REQUEST);
    }
}

export class DuplicateTransactionException extends HttpException {
    constructor(idempotencyKey: string) {
        super(
            `Transaction with idempotency key ${idempotencyKey} already processed`,
            HttpStatus.CONFLICT,
        );
    }
}

export class SameWalletTransferException extends HttpException {
    constructor() {
        super(
            'Cannot transfer to the same wallet',
            HttpStatus.BAD_REQUEST,
        );
    }
}
