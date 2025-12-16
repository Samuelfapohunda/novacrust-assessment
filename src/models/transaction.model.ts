export enum TransactionType {
    FUND = 'FUND',
    TRANSFER_IN = 'TRANSFER_IN',
    TRANSFER_OUT = 'TRANSFER_OUT',
}

export class Transaction {
    id: string;
    walletId: string;
    type: TransactionType;
    amount: number;
    relatedWalletId?: string;
    idempotencyKey?: string;
    createdAt: Date;

    constructor(
        id: string,
        walletId: string,
        type: TransactionType,
        amount: number,
        relatedWalletId?: string,
        idempotencyKey?: string,
    ) {
        this.id = id;
        this.walletId = walletId;
        this.type = type;
        this.amount = amount;
        this.relatedWalletId = relatedWalletId;
        this.idempotencyKey = idempotencyKey;
        this.createdAt = new Date();
    }
}
